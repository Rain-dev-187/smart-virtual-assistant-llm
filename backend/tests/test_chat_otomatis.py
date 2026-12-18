"""Tes mode otomatis chat: backend memutuskan rute web/dokumen/chat.

Keluhan uji 17 Des 2026: VITY harus pencet chip "Cari web" / "Tanya
dokumen" dulu baru mau menjawab dari internet/dokumen. Sekarang chat
biasa (/api/chat, tanpa chip) merutekan pertanyaan sendiri; chip
manual tetap memanggil endpoint web/RAG langsung dan menang atas
otomatis. Semua layanan luar di-mock, tanpa kunci asli dan tanpa
jaringan.
"""

import os

# Pakai SQLite lokal untuk test (sebelum app diimpor & engine dibuat)
os.environ.setdefault("DATABASE_URL", "sqlite:///./test-vity.db")

import pytest
from fastapi.testclient import TestClient

from app.core.config import settings
from app.db import chat_store as store
from app.main import app
from app.services import chat_otomatis
from app.services.chat_otomatis import tentukan_rute
from app.services.rag import layanan_rag
from app.services.search import SearchError

client = TestClient(app)

DOKUMEN = ["Laporan-Perencanaan-SDM-Kopi-Keranjang-Kelompok-10.pdf",
           "dokumen-vity.txt"]


# Persiapan tiap tes: auth mati, riwayat kosong, dan daftar dokumen
# terindeks dianggap ada (tanpa membaca folder dokumen sungguhan).
@pytest.fixture(autouse=True)
def siapkan(monkeypatch):
    store.reset_store()
    monkeypatch.setattr(settings, "api_key", "")
    monkeypatch.setattr(layanan_rag, "nama_dokumen", list(DOKUMEN))
    monkeypatch.setattr(layanan_rag, "dokumen_terakhir", DOKUMEN[0])
    monkeypatch.setattr(layanan_rag, "indeks", object())


# Tes: pertanyaan data terbaru/eksternal terute ke pencarian web.
@pytest.mark.parametrize("pertanyaan", [
    "berita teknologi terbaru hari ini apa?",
    "harga bitcoin hari ini berapa?",
    "cuaca Bandung besok bagaimana?",
    "kurs dolar sekarang berapa?",
    "siapa presiden Indonesia sekarang?",
    "skor pertandingan tadi malam berapa?",
    "cari di internet tentang mesin RB26",
    "berapa harga iPhone 16 sekarang?",
])
def test_rute_web(pertanyaan):
    assert tentukan_rute(pertanyaan, DOKUMEN, DOKUMEN[0]) == "web"


# Tes: pertanyaan yang merujuk dokumen terindeks terute ke RAG.
@pytest.mark.parametrize("pertanyaan", [
    "isi dokumen ini apa saja",
    "ringkas laporan ini",
    "menurut dokumen, berapa gap karyawannya?",
    "di dalam laporan disebutkan apa saja?",
    "berapa gap karyawan kopi keranjang?",
    "jelaskan laporan kopi keranjang",
    "kesimpulannya apa?",
    # Frasa pendek sesudah unggah (video demo 17 Des 2026): tanpa kata
    # "dokumen" pun harus terute ke dokumen terakhir yang diunggah.
    "isi nya apa saja",
    "isinya apa?",
    "isi apa saja",
    "jelaskan isinya",
    "ringkas",
])
def test_rute_dokumen(pertanyaan):
    assert tentukan_rute(pertanyaan, DOKUMEN, DOKUMEN[0]) == "dokumen"


# Tes: pertanyaan biasa tidak memicu web/dokumen yang tidak perlu.
@pytest.mark.parametrize("pertanyaan", [
    "halo, apa kabar?",
    "jelaskan proses fotosintesis",
    "apa itu bitcoin?",
    "jelaskan struktur teks berita",
    "berapa hasil 12 x 8?",
    "bisa berselancar di internet?",
    "hari ini aku capek banget",
    "buatkan contoh kalimat pasif",
    "kenapa langit berwarna biru?",
    # Kata "isi" pada pertanyaan umum bukan rujukan dokumen.
    "apa isi kandungan gizi bayam?",
])
def test_rute_chat_biasa(pertanyaan):
    assert tentukan_rute(pertanyaan, DOKUMEN, DOKUMEN[0]) == "chat"


# Tes: tanpa dokumen terindeks, rujukan dokumen tidak memaksa rute
# dokumen (chat biasa bisa menjelaskan cara mengunggah).
def test_rute_dokumen_tanpa_dokumen_jadi_chat():
    assert tentukan_rute("isi dokumen ini apa saja", [], None) == "chat"
    assert tentukan_rute("kesimpulannya apa?", [], None) == "chat"
    # Frasa isi pendek tanpa konteks unggahan tidak salah rute, walau
    # ada dokumen terindeks: yang membuatnya rujukan adalah unggahan
    # terakhir, bukan sekadar keberadaan dokumen.
    assert tentukan_rute("isi nya apa saja", DOKUMEN, None) == "chat"
    assert tentukan_rute("isinya apa?", DOKUMEN, None) == "chat"
    assert tentukan_rute("isi nya apa saja", [], None) == "chat"


# Tes ujung ke ujung: pertanyaan terbaru tanpa chip dijawab dari web
# beserta sumbernya, rute dan sumber ikut di respons /api/chat.
def test_chat_otomatis_ke_web(monkeypatch):
    # Pengganti pencarian Tavily: jawaban + satu sumber contoh.
    def jawab_palsu(pertanyaan, maks_hasil=5):
        return {
            "answer": "Harga Bitcoin hari ini naik. [1]",
            "sources": [{
                "title": "Contoh Sumber",
                "url": "https://contoh.id/bitcoin",
                "content": "Cuplikan.",
                "score": 0.9,
            }],
            "mode": "search-llm",
        }

    monkeypatch.setattr(
        chat_otomatis.layanan_search, "jawab_pencarian", jawab_palsu
    )
    r = client.post("/api/chat", json={"message": "harga bitcoin hari ini berapa?"})
    assert r.status_code == 200
    body = r.json()
    assert body["rute"] == "web"
    assert body["mode"] == "search-llm"
    assert body["sumber_web"][0]["url"] == "https://contoh.id/bitcoin"
    assert body["sumber_dokumen"] == []


# Tes ujung ke ujung: pertanyaan dokumen tanpa chip dijawab dari RAG
# beserta sumber dokumennya.
def test_chat_otomatis_ke_dokumen(monkeypatch):
    # Pengganti jawaban RAG: jawaban + satu sumber dokumen contoh.
    def jawab_palsu(pertanyaan, top_k=3):
        return {
            "jawaban": "Gap-nya satu orang Barista dan Kasir.",
            "mode": "rag-llm",
            "mode_pencarian": "tfidf (lokal offline)",
            "sumber": [{"sumber": DOKUMEN[0], "skor": 1.0, "teks": "Gap 1."}],
        }

    monkeypatch.setattr(layanan_rag, "jawab", jawab_palsu)
    r = client.post("/api/chat", json={"message": "isi dokumen ini apa saja"})
    assert r.status_code == 200
    body = r.json()
    assert body["rute"] == "dokumen"
    assert body["sumber_dokumen"][0]["sumber"] == DOKUMEN[0]
    assert body["sumber_web"] == []


# Tes: pertanyaan biasa tetap chat LLM biasa (di sini mode stub karena
# kunci LLM kosong), tanpa sumber web/dokumen.
def test_chat_otomatis_biasa_tetap_chat(monkeypatch):
    monkeypatch.setattr(settings, "llm_api_key", "")
    monkeypatch.setattr(settings, "llm_model", "")
    r = client.post("/api/chat", json={"message": "jelaskan proses fotosintesis"})
    assert r.status_code == 200
    body = r.json()
    assert body["rute"] == "chat"
    assert body["mode"] == "stub"
    assert body["sumber_web"] == [] and body["sumber_dokumen"] == []


# Tes: kegagalan Tavily pada rute otomatis tidak menjadi error 500;
# jawaban jatuh ke LLM biasa dengan catatan jujur.
def test_chat_otomatis_web_gagal_jatuh_ke_chat(monkeypatch):
    # Pengganti pencarian yang selalu gagal seperti Tavily bermasalah.
    def jawab_gagal(pertanyaan, maks_hasil=5):
        raise SearchError("Pencarian web sedang bermasalah.")

    monkeypatch.setattr(
        chat_otomatis.layanan_search, "jawab_pencarian", jawab_gagal
    )
    monkeypatch.setattr(
        chat_otomatis.llm, "generate_reply",
        lambda pesan, history=None: ("Jawaban dari pengetahuan saya.", "llm"),
    )
    r = client.post("/api/chat", json={"message": "cuaca Bandung besok bagaimana?"})
    assert r.status_code == 200
    body = r.json()
    assert body["rute"] == "chat"
    assert "Pencarian web sedang bermasalah" in body["reply"]
    assert "Jawaban dari pengetahuan saya." in body["reply"]


# Tes: chip manual menang atas otomatis — endpoint RAG tetap menjawab
# dari dokumen walau pertanyaannya berbau web, dan endpoint web tetap
# menjawab dari web walau pertanyaannya berbau dokumen.
def test_chip_manual_menang_atas_otomatis(monkeypatch):
    # Pengganti jawaban RAG untuk endpoint manual /api/rag/query.
    def rag_palsu(pertanyaan, top_k=3):
        return {
            "jawaban": "Dari dokumen.",
            "mode": "rag-llm",
            "mode_pencarian": "tfidf (lokal offline)",
            "sumber": [],
        }

    # Pengganti pencarian web untuk endpoint manual /api/search/query.
    def web_palsu(pertanyaan, maks_hasil=5):
        return {"answer": "Dari web.", "sources": [], "mode": "search-llm"}

    monkeypatch.setattr(layanan_rag, "jawab", rag_palsu)
    r = client.post(
        "/api/rag/query", json={"pertanyaan": "harga bitcoin hari ini berapa?"}
    )
    assert r.status_code == 200
    assert r.json()["jawaban"] == "Dari dokumen."

    import app.api.routes.search as rute_search

    monkeypatch.setattr(rute_search, "jawab_pencarian", web_palsu)
    r2 = client.post(
        "/api/search/query", json={"question": "isi dokumen ini apa saja"}
    )
    assert r2.status_code == 200
    assert r2.json()["answer"] == "Dari web."
