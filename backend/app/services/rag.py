"""Layanan RAG (Retrieval-Augmented Generation) untuk backend VITY (#25).

Adaptasi dari prototipe rag/Rag_Pipeline.py ke dalam backend:
- Dokumen .txt/.md/.pdf dibaca dari folder dokumen (bawaan: rag/dokumen
  di akar repo, bisa dioverride lewat RAG_DOCS_DIR di .env).
- Teks dipotong (chunking) 600 karakter dengan overlap 100.
- Pencarian bawaan TF-IDF lokal murni Python (tanpa kunci API, tanpa
  numpy), sehingga backend tetap ringan di laptop tanpa Docker.
- Bila GEMINI_API_KEY terisi, pencarian hybrid: TF-IDF lokal dan
  embedding Gemini (semantik) jalan bersamaan, hasilnya digabung
  dengan Reciprocal Rank Fusion (RRF). Bila API gagal, otomatis
  kembali ke TF-IDF lokal saja.
- Jawaban disusun model bahasa yang sudah ada (services/llm.py) dari
  potongan konteks + nama sumbernya. Bila LLM belum terkonfigurasi
  (mode stub) atau gagal, yang dikembalikan potongan konteks dan
  sumbernya saja secara jujur, bukan jawaban karangan.
- PDF hasil pindai tanpa lapisan teks dibaca dengan OCR (RapidOCR +
  PyMuPDF, keduanya paket pip biasa sehingga jalan di Windows tanpa
  Docker dan tanpa memasang Tesseract). Bila OCR tidak tersedia atau
  gagal, dokumen dilewati apa adanya, tidak dikarang isinya.
"""

import io
import json
import logging
import math
import os
import re
import urllib.error
import urllib.request
from collections import Counter
from dataclasses import dataclass
from pathlib import Path

from app.core.config import settings
from app.services import llm

UKURAN_CHUNK = 600
OVERLAP_CHUNK = 100
SKOR_MINIMUM_DENSE = 0.3
FORMAT_DIDUKUNG = {".txt", ".md", ".pdf"}
# PDF dengan teks hasil ekstraksi di bawah ambang ini dianggap hasil
# pindai, lalu dibaca ulang dengan OCR per halaman.
AMBANG_TEKS_PDF = 20
# Resolusi render halaman untuk OCR; 200 dpi cukup terbaca dan ringan.
DPI_OCR = 200

# Pertanyaan yang merujuk dokumen yang baru diunggah ("isi dokumen ini
# apa saja", "ringkas file ini"). Kata-katanya terlalu umum untuk
# pencarian TF-IDF/embedding, jadi konteksnya diambil dari awal
# dokumen terakhir yang diunggah, bukan hasil pencarian kata.
POLA_RUJUKAN_DOKUMEN = re.compile(
    r"\b(dokumen|file|berkas|laporan) ini\b|\bisi (dokumen|file|berkas)\b"
    r"|\bringkas(an)? (dokumen|file|berkas|laporan)\b",
    re.IGNORECASE,
)

pencatat = logging.getLogger(__name__)

# Mesin OCR dibuat sekali dan dipakai ulang (memuat modelnya berat).
_mesin_ocr = None


@dataclass
class Potongan:
    """Satu potongan teks (chunk) beserta nama dokumen sumbernya."""

    sumber: str
    teks: str


# Memecah teks menjadi kata huruf kecil tanpa tanda baca untuk TF-IDF.
def tokenisasi(teks: str) -> list[str]:
    return re.findall(r"[a-z0-9]+", teks.lower())


# Membuat mesin OCR RapidOCR sekali saja; impor malas agar backend
# tetap jalan di mesin yang belum memasang paket OCR-nya.
def _ambil_mesin_ocr():
    global _mesin_ocr
    if _mesin_ocr is None:
        from rapidocr_onnxruntime import RapidOCR

        _mesin_ocr = RapidOCR()
    return _mesin_ocr


# Membaca PDF hasil pindai dengan OCR: tiap halaman dirender jadi
# gambar oleh PyMuPDF lalu dikenali tulisannya oleh RapidOCR. Isi
# dokumen hanya diperlakukan sebagai gambar/teks, tidak pernah
# dijalankan sebagai perintah. Kegagalan apa pun dikembalikan
# sebagai teks kosong dengan catatan log, bukan teks karangan.
def ocr_pdf(data: bytes) -> str:
    try:
        import numpy as np
        import pymupdf

        mesin = _ambil_mesin_ocr()
        dokumen = pymupdf.open(stream=data, filetype="pdf")
        teks_per_halaman: list[str] = []
        for halaman in dokumen:
            peta_piksel = halaman.get_pixmap(dpi=DPI_OCR)
            gambar = np.frombuffer(peta_piksel.samples, dtype=np.uint8).reshape(
                peta_piksel.height, peta_piksel.width, peta_piksel.n
            )
            if peta_piksel.n == 4:
                gambar = gambar[:, :, :3]
            hasil, _ = mesin(gambar)
            baris = [item[1] for item in hasil] if hasil else []
            teks_per_halaman.append("\n".join(baris))
        return "\n".join(teks_per_halaman).strip()
    except (ImportError, OSError, RuntimeError, ValueError) as e:
        # OCR cadangan tidak boleh menjatuhkan backend.
        pencatat.warning("OCR PDF gagal, dokumen dilewati: %s", e)
        return ""


# Membaca isi teks dari berkas .txt/.md, atau mengekstrak teks PDF
# dengan pypdf yang diimpor malas (backend tetap jalan tanpa pypdf).
# PDF tanpa lapisan teks (hasil pindai) dibaca ulang dengan OCR.
def baca_teks(nama: str, data: bytes) -> str:
    akhiran = Path(nama).suffix.lower()
    if akhiran in {".txt", ".md"}:
        return data.decode("utf-8", errors="ignore")
    if akhiran == ".pdf":
        try:
            from pypdf import PdfReader
        except ImportError as e:
            raise ValueError(
                "Pustaka pypdf belum terpasang. Jalankan pip install -r requirements.txt."
            ) from e
        pembaca = PdfReader(io.BytesIO(data))
        teks = "\n".join(halaman.extract_text() or "" for halaman in pembaca.pages)
        if len(teks.strip()) < AMBANG_TEKS_PDF:
            teks_ocr = ocr_pdf(data)
            if teks_ocr:
                return teks_ocr
        return teks
    raise ValueError(f"Format berkas tidak didukung: {akhiran or nama}")


# Memotong teks panjang menjadi potongan 600 karakter dengan overlap 100
# agar konteks kalimat di batas potongan tidak hilang.
def potong_teks(
    teks: str,
    sumber: str,
    ukuran: int = UKURAN_CHUNK,
    overlap: int = OVERLAP_CHUNK,
) -> list[Potongan]:
    if ukuran <= overlap:
        raise ValueError("ukuran chunk harus lebih besar dari overlap.")
    bersih = re.sub(r"\s+", " ", teks).strip()
    if not bersih:
        return []
    langkah = ukuran - overlap
    potongan: list[Potongan] = []
    for awal in range(0, len(bersih), langkah):
        segmen = bersih[awal : awal + ukuran].strip()
        if segmen:
            potongan.append(Potongan(sumber=sumber, teks=segmen))
        if awal + ukuran >= len(bersih):
            break
    return potongan


# Menghitung vektor TF-IDF ternormalisasi untuk satu daftar token,
# memakai nilai IDF korpus yang sudah dihitung sebelumnya.
def _vektor_tfidf(token: list[str], idf: dict[str, float]) -> dict[str, float]:
    if not token:
        return {}
    hitung = Counter(token)
    total = len(token)
    vektor = {
        kata: (jumlah / total) * idf[kata]
        for kata, jumlah in hitung.items()
        if kata in idf
    }
    panjang = math.sqrt(sum(nilai * nilai for nilai in vektor.values()))
    if panjang == 0:
        return {}
    return {kata: nilai / panjang for kata, nilai in vektor.items()}


class IndeksTFIDF:
    """Indeks pencarian lokal berbasis TF-IDF dan cosine similarity."""

    # Membangun kosakata, nilai IDF, dan vektor tiap potongan dokumen.
    def __init__(self, potongan: list[Potongan]) -> None:
        self.potongan = potongan
        token_per_potongan = [tokenisasi(p.teks) for p in potongan]
        frekuensi_dokumen: Counter[str] = Counter()
        for token in token_per_potongan:
            frekuensi_dokumen.update(set(token))
        jumlah_dokumen = len(token_per_potongan)
        self.idf = {
            kata: math.log((1 + jumlah_dokumen) / (1 + df)) + 1.0
            for kata, df in frekuensi_dokumen.items()
        }
        self.vektor = [_vektor_tfidf(token, self.idf) for token in token_per_potongan]

    # Mencari top_k potongan paling relevan; hanya skor di atas 0 yang
    # dikembalikan agar pertanyaan di luar dokumen tidak dipaksakan.
    def cari(self, pertanyaan: str, top_k: int = 3) -> list[tuple[Potongan, float]]:
        vektor_tanya = _vektor_tfidf(tokenisasi(pertanyaan), self.idf)
        if not vektor_tanya:
            return []
        skor: list[tuple[Potongan, float]] = []
        for potongan, vektor in zip(self.potongan, self.vektor):
            nilai = sum(
                bobot * vektor.get(kata, 0.0) for kata, bobot in vektor_tanya.items()
            )
            if nilai > 0:
                skor.append((potongan, nilai))
        skor.sort(key=lambda pasangan: pasangan[1], reverse=True)
        return skor[:top_k]


# Memanggil endpoint embedContent Gemini; kunci API dikirim lewat
# header x-goog-api-key, bukan lewat alamat URL.
def _embedding_gemini(teks: str, jenis_tugas: str, api_key: str) -> list[float]:
    url = (
        "https://generativelanguage.googleapis.com/v1beta/models/"
        "gemini-embedding-001:embedContent"
    )
    muatan = {
        "model": "models/gemini-embedding-001",
        "content": {"parts": [{"text": teks}]},
        "taskType": jenis_tugas,
        "outputDimensionality": 768,
    }
    permintaan = urllib.request.Request(
        url,
        data=json.dumps(muatan).encode("utf-8"),
        headers={"Content-Type": "application/json", "x-goog-api-key": api_key},
        method="POST",
    )
    with urllib.request.urlopen(permintaan, timeout=30) as respons:
        isi = json.loads(respons.read().decode("utf-8"))
    vektor = [float(nilai) for nilai in isi["embedding"]["values"]]
    panjang = math.sqrt(sum(nilai * nilai for nilai in vektor))
    return [nilai / panjang for nilai in vektor] if panjang else vektor


class IndeksEmbedding:
    """Indeks pencarian semantik memakai embedding Gemini."""

    # Meng-embedding seluruh potongan dokumen sekali saat indeks dibangun.
    def __init__(self, potongan: list[Potongan], api_key: str) -> None:
        self.potongan = potongan
        self.api_key = api_key
        self.vektor = [
            _embedding_gemini(p.teks, "RETRIEVAL_DOCUMENT", api_key) for p in potongan
        ]

    # Mencari top_k potongan paling mirip maknanya; potongan di bawah
    # ambang skor minimum disaring agar konteks tetap relevan.
    def cari(self, pertanyaan: str, top_k: int = 3) -> list[tuple[Potongan, float]]:
        vektor_tanya = _embedding_gemini(pertanyaan, "RETRIEVAL_QUERY", self.api_key)
        skor = [
            (
                potongan,
                sum(a * b for a, b in zip(vektor_tanya, vektor)),
            )
            for potongan, vektor in zip(self.potongan, self.vektor)
        ]
        relevan = [pasangan for pasangan in skor if pasangan[1] >= SKOR_MINIMUM_DENSE]
        relevan.sort(key=lambda pasangan: pasangan[1], reverse=True)
        return relevan[:top_k]


# Konstanta RRF standar; peringkat teratas berbobot paling besar,
# peringkat bawah tetap menyumbang sedikit.
KONSTANTA_RRF = 60


class IndeksHybrid:
    """Pencarian hybrid TF-IDF + embedding Gemini, digabung via RRF.

    TF-IDF menangkap kata persis (nama, kode, angka), embedding
    menangkap makna. RRF menggabungkan peringkat dari kedua metode
    tanpa perlu menyamakan skala skornya yang berbeda.
    """

    # Membangun kedua indeks dari potongan yang sama.
    def __init__(self, potongan: list[Potongan], api_key: str) -> None:
        self.potongan = potongan
        self.indeks_tfidf = IndeksTFIDF(potongan)
        self.indeks_embedding = IndeksEmbedding(potongan, api_key)

    # Mencari dari kedua metode lalu menggabungkan peringkatnya:
    # skor akhir = jumlah 1/(60 + peringkat) dari tiap metode.
    # Kandidat diambil lebih banyak dari top_k agar potongan yang
    # kuat di satu metode tidak hilang sebelum digabung. Bila
    # embedding gagal saat pertanyaan, hasil TF-IDF tetap dipakai.
    def cari(self, pertanyaan: str, top_k: int = 3) -> list[tuple[Potongan, float]]:
        kandidat = max(top_k * 3, 10)
        hasil_tfidf = self.indeks_tfidf.cari(pertanyaan, top_k=kandidat)
        try:
            hasil_embedding = self.indeks_embedding.cari(
                pertanyaan, top_k=kandidat
            )
        except (urllib.error.URLError, KeyError, ValueError):
            hasil_embedding = []
        skor_gabungan: dict[int, float] = {}
        for hasil in (hasil_tfidf, hasil_embedding):
            for peringkat, (potongan, _skor) in enumerate(hasil, start=1):
                kunci = id(potongan)
                skor_gabungan[kunci] = skor_gabungan.get(kunci, 0.0) + 1.0 / (
                    KONSTANTA_RRF + peringkat
                )
        # Peta id ke potongan agar hasil gabungan bisa disusun ulang.
        peta = {id(p): p for p in self.potongan}
        terurut = sorted(
            skor_gabungan.items(), key=lambda pasangan: pasangan[1], reverse=True
        )
        return [(peta[kunci], skor) for kunci, skor in terurut[:top_k]]


# Menentukan folder dokumen: RAG_DOCS_DIR di .env bila diisi, selain itu
# folder rag/dokumen di akar repo (dua tingkat di atas backend/).
def folder_dokumen() -> Path:
    if settings.rag_docs_dir:
        return Path(settings.rag_docs_dir)
    akar_repo = Path(__file__).resolve().parents[3]
    return akar_repo / "rag" / "dokumen"


class LayananRAG:
    """Memuat dokumen, membangun indeks, dan menjawab pertanyaan."""

    # Keadaan awal kosong; indeks dibangun malas saat pertama dipakai.
    def __init__(self) -> None:
        self.potongan: list[Potongan] = []
        self.indeks = None
        self.mode_pencarian = "belum-dimuat"
        self.nama_dokumen: list[str] = []
        # Nama dokumen terakhir yang diunggah pengguna; dipakai untuk
        # menjawab pertanyaan "isi dokumen ini apa saja".
        self.dokumen_terakhir: str | None = None

    # Membaca ulang seluruh dokumen di folder dan membangun indeks baru;
    # embedding Gemini dipakai bila kuncinya ada, selain itu TF-IDF.
    def muat_ulang(self) -> dict:
        folder = folder_dokumen()
        folder.mkdir(parents=True, exist_ok=True)
        potongan: list[Potongan] = []
        nama_dokumen: list[str] = []
        for berkas in sorted(folder.iterdir()):
            if berkas.is_file() and berkas.suffix.lower() in FORMAT_DIDUKUNG:
                teks = baca_teks(berkas.name, berkas.read_bytes()).strip()
                if teks:
                    nama_dokumen.append(berkas.name)
                    potongan.extend(potong_teks(teks, berkas.name))
        self.potongan = potongan
        self.nama_dokumen = nama_dokumen
        self.indeks, self.mode_pencarian = self._buat_indeks(potongan)
        return self.status()

    # Memilih indeks hybrid bila GEMINI_API_KEY ada; kegagalan API
    # tidak boleh menjatuhkan backend, jadi kembali ke TF-IDF lokal.
    def _buat_indeks(self, potongan: list[Potongan]):
        api_key = (settings.gemini_api_key or os.getenv("GEMINI_API_KEY", "")).strip()
        if api_key and potongan:
            try:
                return IndeksHybrid(potongan, api_key), "hybrid (tfidf + gemini-embedding-001)"
            except (urllib.error.URLError, KeyError, ValueError):
                pass
        return IndeksTFIDF(potongan), "tfidf (lokal offline)"

    # Ringkasan keadaan indeks untuk endpoint status dan laporan unggah.
    def status(self) -> dict:
        return {
            "dokumen": self.nama_dokumen,
            "jumlah_dokumen": len(self.nama_dokumen),
            "jumlah_potongan": len(self.potongan),
            "mode_pencarian": self.mode_pencarian,
            "folder_dokumen": str(folder_dokumen()),
        }

    # Menyimpan berkas unggahan ke folder dokumen lalu mengindeks ulang,
    # supaya dokumen baru langsung bisa ditanyakan isinya.
    def simpan_dokumen(self, nama: str, data: bytes) -> dict:
        nama_aman = Path(nama).name
        if Path(nama_aman).suffix.lower() not in FORMAT_DIDUKUNG:
            raise ValueError("Format tidak didukung. Pakai .txt, .md, atau .pdf.")
        if not data:
            raise ValueError("Berkas kosong.")
        # Validasi isi bisa dibaca sebelum disimpan ke folder dokumen.
        if not baca_teks(nama_aman, data).strip():
            raise ValueError("Tidak ada teks yang bisa dibaca dari berkas itu.")
        folder = folder_dokumen()
        folder.mkdir(parents=True, exist_ok=True)
        (folder / nama_aman).write_bytes(data)
        self.dokumen_terakhir = nama_aman
        return self.muat_ulang()

    # Menyusun prompt berisi konteks hasil pencarian dan pertanyaan,
    # dengan perintah menjawab hanya dari konteks dan menyebut sumber.
    def _susun_prompt(
        self, pertanyaan: str, hasil: list[tuple[Potongan, float]]
    ) -> str:
        blok_konteks = "\n\n---\n\n".join(
            f"[Sumber: {potongan.sumber} | Skor: {skor:.3f}]\n{potongan.teks}"
            for potongan, skor in hasil
        )
        daftar = ", ".join(self.nama_dokumen) or "(tidak ada)"
        return (
            "Jawab pertanyaan berikut hanya berdasarkan konteks dokumen di bawah ini. "
            "Dilarang memakai pengetahuan di luar konteks dan dilarang mengarang nama "
            "dokumen, topik, atau isi yang tidak tertulis di konteks. Sertakan nama "
            "sumber dokumen jika relevan. Jika jawabannya tidak tersedia di konteks "
            "atau konteksnya tidak berhubungan dengan pertanyaan, katakan dengan jujur "
            "bahwa informasi tidak ditemukan di dokumen yang tersedia.\n\n"
            f"DOKUMEN TERSEDIA: {daftar}\n\n"
            f"KONTEKS:\n{blok_konteks}\n\n"
            f"PERTANYAAN: {pertanyaan}\n"
            "JAWABAN:"
        )

    # Mengambil potongan-potongan awal dokumen terakhir yang diunggah,
    # untuk pertanyaan rujukan seperti "isi dokumen ini apa saja" yang
    # kata kuncinya terlalu umum untuk pencarian. Skornya 1.0 karena
    # potongan ini memang yang dimaksud pengguna.
    def _potongan_dokumen_terakhir(self, top_k: int) -> list[tuple[Potongan, float]]:
        if not self.dokumen_terakhir:
            return []
        awal = [p for p in self.potongan if p.sumber == self.dokumen_terakhir]
        return [(potongan, 1.0) for potongan in awal[:top_k]]

    # Menjawab pertanyaan dari dokumen: cari potongan relevan, lalu minta
    # LLM menyusun jawaban; tanpa LLM, kembalikan konteksnya apa adanya.
    # Pertanyaan yang merujuk dokumen yang baru diunggah dijawab dari
    # awal dokumen itu, bukan dari hasil pencarian kata yang umum.
    def jawab(self, pertanyaan: str, top_k: int = 3) -> dict:
        if self.indeks is None:
            self.muat_ulang()
        hasil = self.indeks.cari(pertanyaan, top_k=top_k)
        if POLA_RUJUKAN_DOKUMEN.search(pertanyaan):
            awal = self._potongan_dokumen_terakhir(top_k)
            if awal:
                sudah_ada = {id(potongan) for potongan, _ in awal}
                hasil = awal + [
                    pasangan for pasangan in hasil if id(pasangan[0]) not in sudah_ada
                ]
        sumber = [
            {"sumber": potongan.sumber, "skor": round(skor, 3), "teks": potongan.teks}
            for potongan, skor in hasil
        ]
        if not hasil:
            return {
                "jawaban": (
                    "Informasi tidak ditemukan di dokumen yang tersedia. "
                    "Coba pertanyaan lain atau unggah dokumen yang relevan."
                ),
                "mode": "rag-tanpa-konteks",
                "mode_pencarian": self.mode_pencarian,
                "sumber": [],
            }
        balasan, mode_llm = llm.generate_reply(self._susun_prompt(pertanyaan, hasil))
        if mode_llm != "llm":
            # LLM belum terkonfigurasi/gagal: jujur kembalikan konteksnya.
            konteks = "\n\n".join(
                f"[{item['sumber']}] {item['teks']}" for item in sumber
            )
            return {
                "jawaban": (
                    "LLM belum aktif, jadi ini potongan dokumen yang paling "
                    f"relevan:\n\n{konteks}"
                ),
                "mode": "rag-konteks",
                "mode_pencarian": self.mode_pencarian,
                "sumber": sumber,
            }
        return {
            "jawaban": balasan,
            "mode": "rag-llm",
            "mode_pencarian": self.mode_pencarian,
            "sumber": sumber,
        }


# Satu instans bersama untuk seluruh backend (indeks dibangun sekali).
layanan_rag = LayananRAG()
