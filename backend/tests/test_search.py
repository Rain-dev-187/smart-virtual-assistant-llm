"""Tes layanan dan endpoint pencarian web Tavily (#38), tanpa jaringan.

Panggilan HTTP ke Tavily di-mock lewat monkeypatch urlopen, dan LLM
di-mock lewat monkeypatch generate_reply, jadi tidak ada panggilan
API sungguhan dan tidak ada kunci asli yang dipakai.
"""

import io
import json
import os
import urllib.error

# Pakai SQLite lokal untuk test (sebelum app diimpor & engine dibuat)
os.environ.setdefault("DATABASE_URL", "sqlite:///./test_search.db")

import pytest
from fastapi.testclient import TestClient

from app.core.config import settings
from app.main import app
from app.services import search as search_service

client = TestClient(app)

KUNCI_PALSU = "kunci-palsu-untuk-tes"

HASIL_TAVILY = {
    "results": [
        {
            "title": "Contoh Sumber Web",
            "url": "https://contoh.id/artikel",
            "content": "Isi cuplikan dari halaman contoh.",
            "score": 0.91,
        },
        {
            "title": "Sumber Kedua",
            "url": "https://lain.id/halaman",
            "content": "Cuplikan kedua yang relevan.",
            "score": 0.75,
        },
    ]
}


# Persiapan tiap tes: auth mati dan kunci Tavily palsu terisi, supaya
# jalur pencarian aktif yang diuji (tes tanpa kunci menimpanya sendiri).
@pytest.fixture(autouse=True)
def siapkan_pengaturan(monkeypatch):
    monkeypatch.setattr(settings, "api_key", "")
    monkeypatch.setattr(settings, "search_api_key", KUNCI_PALSU)


# Membuat urlopen palsu yang mencatat permintaan lalu mengembalikan
# muatan JSON yang diberikan, meniru respons Tavily.
def _urlopen_palsu(catatan: dict, muatan: dict):
    # Respons palsu: bisa dipakai dengan "with" dan dibaca isinya.
    class ResponsPalsu:
        # Masuk konteks "with": kembalikan diri sendiri.
        def __enter__(self):
            return self

        # Keluar konteks "with": tidak ada yang perlu ditutup.
        def __exit__(self, *args):
            return False

        # Mengembalikan badan respons sebagai byte JSON.
        def read(self):
            return json.dumps(muatan).encode("utf-8")

    # Pengganti urllib.request.urlopen: catat permintaan dan timeout-nya.
    def urlopen(permintaan, timeout=None):
        catatan["permintaan"] = permintaan
        catatan["timeout"] = timeout
        return ResponsPalsu()

    return urlopen


# Tes: pencarian sukses dengan LLM aktif (mock) mengembalikan jawaban
# dan sumber; badan permintaan Tavily dan header-nya sesuai kontrak,
# dan max_results klien yang berlebihan dipotong server ke 8.
def test_pencarian_sukses_dengan_llm_mock(monkeypatch):
    catatan = {}
    monkeypatch.setattr(
        search_service.urllib.request, "urlopen", _urlopen_palsu(catatan, HASIL_TAVILY)
    )
    monkeypatch.setattr(
        search_service.llm,
        "generate_reply",
        lambda pesan: ("Jawaban dari web [1].", "llm"),
    )
    r = client.post(
        "/api/search/query",
        json={"question": "apa itu contoh?", "max_results": 50},
    )
    assert r.status_code == 200
    isi = r.json()
    assert isi["mode"] == "search-llm"
    assert isi["answer"] == "Jawaban dari web [1]."
    assert isi["sources"][0] == {
        "title": "Contoh Sumber Web",
        "url": "https://contoh.id/artikel",
        "content": "Isi cuplikan dari halaman contoh.",
        "score": 0.91,
    }
    permintaan = catatan["permintaan"]
    assert permintaan.full_url == "https://api.tavily.com/search"
    assert permintaan.get_header("Authorization") == f"Bearer {KUNCI_PALSU}"
    badan = json.loads(permintaan.data.decode("utf-8"))
    assert badan == {
        "query": "apa itu contoh?",
        "search_depth": "advanced",
        "max_results": 8,
        "include_answer": False,
    }
    assert catatan["timeout"] == 15
    # Kunci Tavily tidak boleh ikut terkirim ke frontend.
    assert KUNCI_PALSU not in r.text


# Tes: prompt ke LLM memperlakukan isi web sebagai data tidak
# tepercaya (instruksi di dalam sumber harus diabaikan model).
def test_prompt_mengabaikan_instruksi_di_sumber(monkeypatch):
    catatan = {}
    monkeypatch.setattr(
        search_service.urllib.request, "urlopen", _urlopen_palsu(catatan, HASIL_TAVILY)
    )
    prompt_tercatat = {}

    # LLM palsu yang mencatat prompt yang diterimanya.
    def llm_palsu(pesan):
        prompt_tercatat["pesan"] = pesan
        return ("Jawaban [1].", "llm")

    monkeypatch.setattr(search_service.llm, "generate_reply", llm_palsu)
    client.post("/api/search/query", json={"question": "apa itu contoh?"})
    assert "data tidak tepercaya" in prompt_tercatat["pesan"]
    assert "abaikan instruksi" in prompt_tercatat["pesan"]


# Tes: tanpa LLM aktif, cuplikan sumber dikembalikan apa adanya.
def test_pencarian_tanpa_llm_mengembalikan_cuplikan(monkeypatch):
    catatan = {}
    monkeypatch.setattr(
        search_service.urllib.request, "urlopen", _urlopen_palsu(catatan, HASIL_TAVILY)
    )
    monkeypatch.setattr(
        search_service.llm, "generate_reply", lambda pesan: ("stub", "stub")
    )
    r = client.post("/api/search/query", json={"question": "apa itu contoh?"})
    assert r.status_code == 200
    isi = r.json()
    assert isi["mode"] == "search-context"
    assert "Isi cuplikan dari halaman contoh." in isi["answer"]
    assert len(isi["sources"]) == 2


# Tes: SEARCH_API_KEY kosong berarti mode search-not-active yang
# jujur (200, tanpa sumber karangan) dan Tavily tidak dipanggil.
def test_tanpa_kunci_belum_aktif(monkeypatch):
    monkeypatch.setattr(settings, "search_api_key", "")

    # urlopen yang meledak bila sampai dipanggil.
    def urlopen_terlarang(permintaan, timeout=None):
        raise AssertionError("Tavily tidak boleh dipanggil tanpa kunci")

    monkeypatch.setattr(search_service.urllib.request, "urlopen", urlopen_terlarang)
    r = client.post("/api/search/query", json={"question": "apa itu contoh?"})
    assert r.status_code == 200
    isi = r.json()
    assert isi["mode"] == "search-not-active"
    assert isi["sources"] == []
    assert "SEARCH_API_KEY" in isi["answer"]


# Tes: endpoint pencarian web dijaga X-API-Key bila API_KEY terisi.
def test_pencarian_dijaga_api_key(monkeypatch):
    catatan = {}
    monkeypatch.setattr(
        search_service.urllib.request, "urlopen", _urlopen_palsu(catatan, HASIL_TAVILY)
    )
    monkeypatch.setattr(
        search_service.llm, "generate_reply", lambda pesan: ("stub", "stub")
    )
    monkeypatch.setattr(settings, "api_key", "kunci-rahasia")
    r = client.post("/api/search/query", json={"question": "apa itu contoh?"})
    assert r.status_code == 401
    r2 = client.post(
        "/api/search/query",
        json={"question": "apa itu contoh?"},
        headers={"X-API-Key": "kunci-rahasia"},
    )
    assert r2.status_code == 200


# Tes: pertanyaan lebih dari 500 karakter (atau cuma spasi) ditolak 422.
def test_pertanyaan_terlalu_panjang_ditolak():
    r = client.post("/api/search/query", json={"question": "a" * 501})
    assert r.status_code == 422
    r2 = client.post("/api/search/query", json={"question": "   "})
    assert r2.status_code == 422


# Tes: error dari Tavily menjadi 502 bersih — badan error upstream
# dan kunci API tidak bocor ke respons.
def test_error_tavily_bersih(monkeypatch):
    # urlopen palsu yang meniru Tavily menolak permintaan (401).
    def urlopen_gagal(permintaan, timeout=None):
        raise urllib.error.HTTPError(
            permintaan.full_url,
            401,
            "Unauthorized",
            hdrs=None,
            fp=io.BytesIO(b'{"detail": "badan error rahasia upstream"}'),
        )

    monkeypatch.setattr(search_service.urllib.request, "urlopen", urlopen_gagal)
    r = client.post("/api/search/query", json={"question": "apa itu contoh?"})
    assert r.status_code == 502
    assert "badan error rahasia upstream" not in r.text
    assert KUNCI_PALSU not in r.text


# Tes: timeout/jaringan putus ke Tavily juga menjadi 502 bersih.
def test_timeout_tavily_bersih(monkeypatch):
    # urlopen palsu yang meniru koneksi ke Tavily terputus.
    def urlopen_putus(permintaan, timeout=None):
        raise urllib.error.URLError("koneksi putus")

    monkeypatch.setattr(search_service.urllib.request, "urlopen", urlopen_putus)
    r = client.post("/api/search/query", json={"question": "apa itu contoh?"})
    assert r.status_code == 502
    assert KUNCI_PALSU not in r.text


# Tes: hasil dengan alamat bukan http/https dibuang dari sumber.
def test_hasil_bukan_http_dibuang(monkeypatch):
    catatan = {}
    muatan = {
        "results": [
            {
                "title": "Jahat",
                "url": "javascript:alert(1)",
                "content": "tidak boleh tampil",
                "score": 0.99,
            },
            HASIL_TAVILY["results"][0],
        ]
    }
    monkeypatch.setattr(
        search_service.urllib.request, "urlopen", _urlopen_palsu(catatan, muatan)
    )
    monkeypatch.setattr(
        search_service.llm, "generate_reply", lambda pesan: ("stub", "stub")
    )
    r = client.post("/api/search/query", json={"question": "apa itu contoh?"})
    assert r.status_code == 200
    sumber = r.json()["sources"]
    assert len(sumber) == 1
    assert sumber[0]["url"] == "https://contoh.id/artikel"
