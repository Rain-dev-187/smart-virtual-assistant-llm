"""Tes layanan dan endpoint RAG (#25), tanpa jaringan.

LLM di-mock lewat monkeypatch supaya tidak ada panggilan API sungguhan.
Folder dokumen diarahkan ke folder sementara berisi dokumen contoh,
jadi tes tidak bergantung pada isi rag/dokumen di repo.
"""

import os

# Pakai SQLite lokal untuk test (sebelum app diimpor & engine dibuat)
os.environ.setdefault("DATABASE_URL", "sqlite:///./test_rag.db")

import pytest
from fastapi.testclient import TestClient

from app.core.config import settings
from app.main import app
from app.services import rag as rag_service
from app.services.rag import IndeksTFIDF, baca_teks, layanan_rag, potong_teks

client = TestClient(app)


# Persiapan tiap tes: folder dokumen sementara, auth mati, tanpa kunci
# Gemini/LLM supaya pencarian TF-IDF lokal dan mode konteks yang diuji.
@pytest.fixture(autouse=True)
def siapkan_folder_dokumen(tmp_path, monkeypatch):
    (tmp_path / "kopi.txt").write_text(
        "Kopi Keranjang mempunyai 3 karyawan, kebutuhan 4 karyawan, "
        "jadi gap-nya 1 orang Barista dan Kasir.",
        encoding="utf-8",
    )
    (tmp_path / "vity.txt").write_text(
        "VITY memakai FastAPI untuk backend dan React untuk frontend.",
        encoding="utf-8",
    )
    monkeypatch.setattr(settings, "rag_docs_dir", str(tmp_path))
    monkeypatch.setattr(settings, "gemini_api_key", "")
    monkeypatch.setattr(settings, "api_key", "")
    layanan_rag.indeks = None
    layanan_rag.muat_ulang()
    yield tmp_path
    layanan_rag.indeks = None


# Tes: chunking memotong teks panjang dengan overlap dan sumber tercatat.
def test_potong_teks_dengan_overlap():
    potongan = potong_teks("kata " * 400, "contoh.txt")
    assert len(potongan) > 1
    assert all(p.sumber == "contoh.txt" for p in potongan)
    assert all(len(p.teks) <= 600 for p in potongan)


# Tes: TF-IDF menemukan potongan dari dokumen yang benar.
def test_tfidf_menemukan_dokumen_yang_benar():
    indeks = IndeksTFIDF(layanan_rag.potongan)
    hasil = indeks.cari("berapa gap karyawan Kopi Keranjang?")
    assert hasil
    assert hasil[0][0].sumber == "kopi.txt"
    assert hasil[0][1] > 0


# Tes: pertanyaan di luar dokumen tidak menghasilkan konteks.
def test_tfidf_pertanyaan_di_luar_dokumen_kosong():
    indeks = IndeksTFIDF(layanan_rag.potongan)
    assert indeks.cari("siapa presiden Indonesia sekarang?") == []


# Tes: status endpoint melaporkan dokumen dan mode TF-IDF lokal.
def test_status_rag():
    r = client.get("/api/rag/status")
    assert r.status_code == 200
    isi = r.json()
    assert isi["jumlah_dokumen"] == 2
    assert isi["mode_pencarian"].startswith("tfidf (lokal offline")


# Tes: tanpa LLM, query mengembalikan potongan konteks dan sumbernya.
def test_query_tanpa_llm_mengembalikan_konteks(monkeypatch):
    monkeypatch.setattr(
        rag_service.llm, "generate_reply", lambda pesan: ("stub", "stub")
    )
    r = client.post(
        "/api/rag/query", json={"pertanyaan": "berapa gap karyawan Kopi Keranjang?"}
    )
    assert r.status_code == 200
    isi = r.json()
    assert isi["mode"] == "rag-konteks"
    assert isi["sumber"][0]["sumber"] == "kopi.txt"
    assert "Barista dan Kasir" in isi["jawaban"]


# Tes: dengan LLM aktif (mock), jawaban LLM diteruskan beserta sumber.
def test_query_dengan_llm_mock(monkeypatch):
    monkeypatch.setattr(
        rag_service.llm,
        "generate_reply",
        lambda pesan: ("Gap-nya 1 orang Barista dan Kasir [kopi.txt].", "llm"),
    )
    r = client.post(
        "/api/rag/query", json={"pertanyaan": "berapa gap karyawan Kopi Keranjang?"}
    )
    assert r.status_code == 200
    isi = r.json()
    assert isi["mode"] == "rag-llm"
    assert "Barista dan Kasir" in isi["jawaban"]
    assert isi["sumber"][0]["sumber"] == "kopi.txt"


# Tes: pertanyaan di luar dokumen dijawab jujur tanpa konteks.
def test_query_di_luar_dokumen():
    r = client.post(
        "/api/rag/query", json={"pertanyaan": "siapa presiden Indonesia sekarang?"}
    )
    assert r.status_code == 200
    isi = r.json()
    assert isi["mode"] == "rag-tanpa-konteks"
    assert isi["sumber"] == []


# Tes: unggah dokumen baru langsung terindeks dan bisa ditanyakan.
def test_unggah_dokumen_baru(monkeypatch):
    monkeypatch.setattr(
        rag_service.llm, "generate_reply", lambda pesan: ("stub", "stub")
    )
    r = client.post(
        "/api/rag/upload",
        files={"file": ("wargaku.txt", b"Langganan WargaKu Rp500.000 per RT per tahun.")},
    )
    assert r.status_code == 200
    assert r.json()["jumlah_dokumen"] == 3
    r2 = client.post(
        "/api/rag/query", json={"pertanyaan": "berapa langganan WargaKu per RT?"}
    )
    assert r2.json()["sumber"][0]["sumber"] == "wargaku.txt"


# Tes: unggah format tidak didukung ditolak dengan 400.
def test_unggah_format_tidak_didukung():
    r = client.post(
        "/api/rag/upload", files={"file": ("gambar.png", b"bukan dokumen")}
    )
    assert r.status_code == 400


# Tes: endpoint RAG dijaga X-API-Key bila API_KEY terisi.
def test_rag_dijaga_api_key(monkeypatch):
    monkeypatch.setattr(settings, "api_key", "kunci-rahasia")
    assert client.get("/api/rag/status").status_code == 401
    r = client.get("/api/rag/status", headers={"X-API-Key": "kunci-rahasia"})
    assert r.status_code == 200


# Membuat PDF kosong tanpa lapisan teks, meniru PDF hasil pindai.
def _pdf_tanpa_teks() -> bytes:
    import io

    from pypdf import PdfWriter

    penulis = PdfWriter()
    penulis.add_blank_page(width=595, height=842)
    penyangga = io.BytesIO()
    penulis.write(penyangga)
    return penyangga.getvalue()


# Tes: PDF tanpa lapisan teks dibaca lewat OCR cadangan (di-mock).
def test_pdf_pindai_dibaca_dengan_ocr(monkeypatch):
    monkeypatch.setattr(
        rag_service, "ocr_pdf", lambda data: "Hasil OCR: iuran kas warga Rp25.000."
    )
    teks = baca_teks("pindai.pdf", _pdf_tanpa_teks())
    assert "iuran kas" in teks


# Tes: OCR gagal/kosong berarti teks kosong jujur, bukan karangan.
def test_pdf_pindai_ocr_gagal_teks_kosong(monkeypatch):
    monkeypatch.setattr(rag_service, "ocr_pdf", lambda data: "")
    assert baca_teks("pindai.pdf", _pdf_tanpa_teks()).strip() == ""


# Tes: unggah PDF pindai (OCR di-mock) terindeks dan bisa ditanyakan.
def test_unggah_pdf_pindai(monkeypatch):
    monkeypatch.setattr(
        rag_service.llm, "generate_reply", lambda pesan: ("stub", "stub")
    )
    monkeypatch.setattr(
        rag_service,
        "ocr_pdf",
        lambda data: "Jadwal layanan RT dibuka Senin sampai Jumat pukul 19.00.",
    )
    r = client.post(
        "/api/rag/upload",
        files={"file": ("layanan.pdf", _pdf_tanpa_teks())},
    )
    assert r.status_code == 200
    r2 = client.post(
        "/api/rag/query", json={"pertanyaan": "kapan jadwal layanan RT dibuka?"}
    )
    assert r2.json()["sumber"][0]["sumber"] == "layanan.pdf"


# Tes: nama berkas unggahan tidak bisa keluar folder dokumen.
def test_unggah_nama_berkas_path_traversal(siapkan_folder_dokumen):
    r = client.post(
        "/api/rag/upload",
        files={"file": ("../jahat.txt", b"isi dokumen contoh")},
    )
    assert r.status_code == 200
    assert (siapkan_folder_dokumen / "jahat.txt").exists()
    assert not (siapkan_folder_dokumen.parent / "jahat.txt").exists()


# Tes: hybrid menggabungkan TF-IDF dan embedding (embedding di-mock
# dengan vektor sederhana berbasis kata kunci agar tanpa jaringan).
def test_hybrid_menggabungkan_tfidf_dan_embedding(monkeypatch):
    def embedding_palsu(teks, jenis_tugas, api_key):
        # Vektor 3 dimensi: iuran, teknologi, lain-lain.
        rendah = teks.lower()
        return [
            1.0 if "iuran" in rendah or "kas" in rendah else 0.0,
            1.0 if "fastapi" in rendah or "teknologi" in rendah else 0.0,
            0.1,
        ]

    monkeypatch.setattr(rag_service, "_embedding_gemini", embedding_palsu)
    potongan = [
        rag_service.Potongan("a.txt", "Iuran kas warga dibayar tiap bulan."),
        rag_service.Potongan("b.txt", "Backend memakai teknologi FastAPI."),
        rag_service.Potongan("c.txt", "Jadwal ronda malam bergiliran."),
    ]
    indeks = rag_service.IndeksHybrid(potongan, "kunci-uji")
    hasil = indeks.cari("berapa iuran kas warga?", top_k=2)
    assert hasil[0][0].sumber == "a.txt"
    # Skor gabungan RRF selalu positif dan menurun.
    assert hasil[0][1] > 0
    if len(hasil) > 1:
        assert hasil[0][1] >= hasil[1][1]


# Tes: hybrid tetap menjawab dari TF-IDF bila embedding gagal saat tanya.
def test_hybrid_tetap_jalan_saat_embedding_gagal(monkeypatch):
    def embedding_gagal(teks, jenis_tugas, api_key):
        raise rag_service.urllib.error.URLError("jaringan mati")

    monkeypatch.setattr(
        rag_service, "_embedding_gemini", lambda t, j, k: [1.0, 0.0]
    )
    potongan = [
        rag_service.Potongan("a.txt", "Iuran kas warga dibayar tiap bulan."),
        rag_service.Potongan("b.txt", "Jadwal ronda malam bergiliran."),
    ]
    indeks = rag_service.IndeksHybrid(potongan, "kunci-uji")
    monkeypatch.setattr(rag_service, "_embedding_gemini", embedding_gagal)
    hasil = indeks.cari("iuran kas warga", top_k=1)
    assert hasil and hasil[0][0].sumber == "a.txt"


# Tes: setelah unggah, pertanyaan rujukan "isi dokumen ini apa saja"
# dijawab dari dokumen yang baru diunggah, bukan dokumen lama
# (temuan uji 17 Des 2026: jawabannya malah soal dokumen lain).
def test_isi_dokumen_ini_dari_unggahan_terakhir(monkeypatch):
    monkeypatch.setattr(
        rag_service.llm, "generate_reply", lambda pesan: ("stub", "stub")
    )
    r = client.post(
        "/api/rag/upload",
        files={
            "file": (
                "laporan-kopi.txt",
                b"Laporan Perencanaan SDM Kopi Keranjang: supply 3 karyawan, "
                b"demand 4 karyawan, gap 1 Barista dan Kasir.",
            )
        },
    )
    assert r.status_code == 200
    r2 = client.post(
        "/api/rag/query", json={"pertanyaan": "isi dokumen ini apa saja"}
    )
    isi = r2.json()
    assert isi["sumber"][0]["sumber"] == "laporan-kopi.txt"
    assert "Kopi Keranjang" in isi["jawaban"]


# Membuat berkas .docx minimal (ZIP berisi word/document.xml) dengan
# paragraf yang diberikan, meniru dokumen Word sungguhan tanpa
# dependensi python-docx.
def _docx_bytes(paragraf: list[str]) -> bytes:
    import io
    import zipfile
    from xml.sax.saxutils import escape

    isi_paragraf = "".join(
        f"<w:p><w:r><w:t>{escape(teks)}</w:t></w:r></w:p>" for teks in paragraf
    )
    document_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<w:document xmlns:w="http://schemas.openxmlformats.org/'
        'wordprocessingml/2006/main"><w:body>'
        f"{isi_paragraf}</w:body></w:document>"
    )
    penyangga = io.BytesIO()
    with zipfile.ZipFile(penyangga, "w") as arsip:
        arsip.writestr("word/document.xml", document_xml)
    return penyangga.getvalue()


# Tes: teks .docx diekstrak per paragraf dengan zipfile+XML bawaan.
def test_baca_teks_docx():
    data = _docx_bytes([
        "Laporan WargaKu: iuran kas Rp25.000 per bulan.",
        "Jadwal ronda malam bergiliran tiap RT.",
    ])
    teks = baca_teks("laporan.docx", data)
    assert "iuran kas Rp25.000" in teks
    assert "Jadwal ronda" in teks


# Tes: berkas .docx rusak ditolak jelas, bukan diam-diam kosong.
def test_unggah_docx_rusak_ditolak():
    r = client.post(
        "/api/rag/upload", files={"file": ("rusak.docx", b"bukan zip sama sekali")}
    )
    assert r.status_code == 400
    assert "tidak valid" in r.json()["detail"]


# Tes: unggah .docx langsung terindeks dan "isi nya apa saja" sesudah
# unggah dijawab dari dokumen .docx itu, bukan dokumen lama
# (kegagalan video demo 17 Des 2026: .docx diam-diam tidak terindeks
# dan frasa "isi nya apa saja" tidak dikenali).
def test_unggah_docx_dan_isi_nya_apa_saja(monkeypatch):
    monkeypatch.setattr(
        rag_service.llm, "generate_reply", lambda pesan: ("stub", "stub")
    )
    r = client.post(
        "/api/rag/upload",
        files={
            "file": (
                "laporan-wargaku.docx",
                _docx_bytes([
                    "Laporan WargaKu: langganan Rp500.000 per RT per tahun, "
                    "iuran kas warga Rp25.000 per bulan."
                ]),
            )
        },
    )
    assert r.status_code == 200
    assert r.json()["jumlah_dokumen"] == 3
    assert r.json()["dokumen_terakhir"] == "laporan-wargaku.docx"
    for pertanyaan in ("isi nya apa saja", "isinya apa?", "isi apa saja"):
        r2 = client.post("/api/rag/query", json={"pertanyaan": pertanyaan})
        isi = r2.json()
        assert isi["sumber"], pertanyaan
        assert all(
            s["sumber"] == "laporan-wargaku.docx" for s in isi["sumber"]
        ), pertanyaan
        assert "WargaKu" in isi["jawaban"], pertanyaan


# Tes: jalan pintas dokumen terakhir menjadikan dokumen itu konteks
# utama prompt LLM (namanya disebut) dan tidak menempel potongan
# dokumen lama yang tidak berhubungan.
def test_prompt_dokumen_terakhir_konteks_utama(monkeypatch):
    prompt_tertangkap = {}

    # Pengganti LLM yang mencatat prompt untuk diperiksa isinya.
    def llm_pencatat(pesan):
        prompt_tertangkap["pesan"] = pesan
        return ("Isinya soal WargaKu.", "llm")

    monkeypatch.setattr(rag_service.llm, "generate_reply", llm_pencatat)
    r = client.post(
        "/api/rag/upload",
        files={
            "file": (
                "laporan-wargaku.docx",
                _docx_bytes(["Laporan WargaKu: iuran kas Rp25.000 per bulan."]),
            )
        },
    )
    assert r.status_code == 200
    r2 = client.post(
        "/api/rag/query", json={"pertanyaan": "isi nya apa saja"}
    )
    assert r2.json()["mode"] == "rag-llm"
    prompt = prompt_tertangkap["pesan"]
    assert "DOKUMEN UTAMA YANG DIMAKSUD PENGGUNA: laporan-wargaku.docx" in prompt
    # Potongan dokumen lama tidak ikut sebagai konteks.
    assert "Kopi Keranjang mempunyai" not in prompt
    assert "FastAPI untuk backend" not in prompt
    assert all(
        s["sumber"] == "laporan-wargaku.docx" for s in r2.json()["sumber"]
    )


# Tes: dokumen_terakhir selamat dari pembuatan ulang layanan
# (meniru restart backend) karena tersimpan sebagai metadata di
# folder dokumen, dan "isinya apa" tetap dijawab dari dokumen itu.
def test_dokumen_terakhir_selamat_restart(monkeypatch):
    monkeypatch.setattr(
        rag_service.llm, "generate_reply", lambda pesan: ("stub", "stub")
    )
    r = client.post(
        "/api/rag/upload",
        files={
            "file": (
                "catatan-baru.txt",
                b"Catatan baru: rapat RT diadakan Sabtu malam pukul 19.30.",
            )
        },
    )
    assert r.status_code == 200
    layanan_baru = rag_service.LayananRAG()
    assert layanan_baru.dokumen_terakhir == "catatan-baru.txt"
    layanan_baru.muat_ulang()
    assert layanan_baru.dokumen_terakhir == "catatan-baru.txt"
    hasil = layanan_baru.jawab("isinya apa", top_k=3)
    assert hasil["sumber"]
    assert all(s["sumber"] == "catatan-baru.txt" for s in hasil["sumber"])
    assert "rapat RT" in hasil["jawaban"]


# Tes: jalur Rust dan jalur Python memberi hasil yang sama persis
# (potongan, urutan, dan skor), dan tanpa modul Rust pencarian tetap
# jalan memakai fallback Python. Bila modul Rust belum terpasang di
# mesin ini, kedua jalur memang Python dan tes tetap berlaku.
def test_rust_dan_python_hasilnya_sama(monkeypatch):
    teks = "Kopi Keranjang karyawan barista kasir. " * 80
    potongan_rust = potong_teks(teks, "kopi.txt")
    indeks_rust = IndeksTFIDF(potongan_rust)
    hasil_rust = indeks_rust.cari("gap karyawan kopi keranjang", top_k=3)

    monkeypatch.setattr(rag_service, "_rust", None)
    potongan_python = potong_teks(teks, "kopi.txt")
    indeks_python = IndeksTFIDF(potongan_python)
    hasil_python = indeks_python.cari("gap karyawan kopi keranjang", top_k=3)

    assert [p.teks for p in potongan_rust] == [p.teks for p in potongan_python]
    assert [p.teks for p, _ in hasil_rust] == [p.teks for p, _ in hasil_python]
    for (_, skor_rust), (_, skor_python) in zip(hasil_rust, hasil_python):
        assert skor_rust == pytest.approx(skor_python)
    # Fallback Python tetap menemukan dokumen yang benar.
    assert hasil_python and hasil_python[0][1] > 0
