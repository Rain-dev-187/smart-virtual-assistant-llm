"""Mode otomatis chat VITY: backend memutuskan rute tiap pertanyaan.

Keluhan uji 17 Des 2026: pengguna harus menekan chip "Cari web" atau
"Tanya dokumen" dulu baru VITY mau menjawab dari internet/dokumen.
Chip itu tetap ada sebagai pilihan manual di frontend (memanggil
endpoint /api/search/query dan /api/rag/query langsung, tidak berubah).
Bila tidak ada chip yang menyala, frontend mengirim pesan ke
/api/chat seperti biasa dan modul inilah yang memutuskan:

- "web"     : pertanyaan butuh data terbaru/eksternal -> Tavily.
- "dokumen" : pertanyaan merujuk dokumen terindeks -> RAG.
- "chat"    : selain itu -> LLM biasa.

Keputusan rute memakai heuristik kata kunci yang deterministik, bukan
klasifikasi LLM: tidak ada biaya dan latensi panggilan model tambahan,
tetap jalan walau kunci LLM kosong, dan perilakunya bisa diuji persis
untuk demo. Sinyalnya sengaja konservatif — pertanyaan biasa (sapaan,
penjelasan materi, hitungan) tidak boleh memicu pencarian web/dokumen
yang tidak perlu; yang memicu hanya rujukan dokumen yang jelas atau
penanda data berubah (hari ini, terbaru, cuaca, harga terkini, dst.).
"""

import re

from app.services import llm
from app.services import search as layanan_search
from app.services.rag import (
    POLA_RUJUKAN_DOKUMEN,
    POLA_RUJUKAN_ISI_TERAKHIR,
    layanan_rag,
)
from app.services.search import SearchError

RUTE_CHAT = "chat"
RUTE_WEB = "web"
RUTE_DOKUMEN = "dokumen"

# Batas pertanyaan pencarian web, sama dengan batas endpoint
# /api/search/query; pesan chat yang lebih panjang dipotong segini.
MAKS_KARAKTER_WEB = 500

# Pengguna terang-terangan minta dicarikan di internet.
POLA_WEB_EKSPLISIT = re.compile(
    r"\b(cari(kan)?|cek|lihat|search|browsing|googling)\b[^.?!]{0,30}"
    r"\b(internet|web|google|online)\b",
    re.IGNORECASE,
)

# Penanda waktu data berubah. Sendirian belum cukup ("hari ini aku
# capek" bukan pertanyaan data), jadi harus disertai kata tanya atau
# kata topik faktual di pola berikutnya.
POLA_WAKTU_BERUBAH = re.compile(
    r"\b(hari ini|kemarin|besok|lusa|tadi malam|semalam|terbaru|terkini|"
    r"saat ini|minggu ini|bulan ini|tahun ini|sekarang)\b",
    re.IGNORECASE,
)
POLA_KATA_TANYA = re.compile(
    r"\b(apa|berapa|bagaimana|gimana|siapa|kapan|di ?mana|cek|info|kabar|"
    r"jadwal|cuaca|harga|berita|skor|kurs)\b|\?",
    re.IGNORECASE,
)

# Topik yang jawabannya berubah dari waktu ke waktu, walau tanpa
# penanda waktu yang eksplisit.
POLA_WEB_TOPIK = re.compile(
    r"\bcuaca\b|\bprakiraan cuaca\b"
    r"|\bberita\b"
    r"|\bkurs\b|\bnilai tukar\b"
    r"|\bberapa harga\b|\bharga\b[^.?!]{0,40}\b(berapa|terbaru|sekarang|"
    r"hari ini|pasaran|naik|turun)\b"
    r"|\bskor (pertandingan|akhir)\b|\bhasil pertandingan\b|\bklasemen\b"
    r"|\b(bitcoin|ethereum|kripto|crypto)\b[^.?!]{0,30}\b(harga|berapa)\b"
    r"|\bharga\b[^.?!]{0,30}\b(bitcoin|ethereum|kripto|crypto|saham|emas|bbm)\b"
    r"|\bgempa\b[^.?!]{0,30}\b(terbaru|hari ini|kemarin|magnitudo|di ?mana)\b"
    r"|\bsiapa (presiden|wapres|wakil presiden|menteri|gubernur|bupati|"
    r"wali ?kota)\b",
    re.IGNORECASE,
)

# Rujukan dokumen yang jelas: menurut/di dalam dokumen, dokumen yang
# diunggah, isi laporan, dan sejenisnya.
POLA_DOKUMEN = re.compile(
    r"\b(menurut|berdasarkan|dari|di dalam|dalam|pada)\s+"
    r"(dokumen|laporan|berkas|file)\b"
    r"|\b(dokumen|laporan|berkas|file)\s+(yang\s+)?(ku|saya|aku)?\s*"
    r"(unggah|upload)\w*"
    r"|\bunggahan\b"
    r"|\bisi\s+(laporan|dokumen|berkas|file)\b",
    re.IGNORECASE,
)

# Pertanyaan lanjutan sesudah unggah dokumen ("kesimpulannya apa?",
# "ringkasannya bagaimana?") hanya dianggap rujukan dokumen bila
# memang ada dokumen terakhir yang diunggah.
POLA_LANJUTAN_DOKUMEN = re.compile(
    r"\b(kesimpulan|ringkasan)(nya)?\b|\b(bab|halaman)\b", re.IGNORECASE
)

# Pertanyaan penjelasan konsep umum: dijawab LLM biasa, bukan web atau
# dokumen, kecuali ada penanda waktu berubah / permintaan eksplisit /
# rujukan "dokumen ini" yang jelas.
POLA_EDUKASI = re.compile(
    r"^\s*(jelaskan|apa itu|apa yang dimaksud|pengertian|definisi|sejarah|"
    r"bagaimana cara|kenapa|mengapa|sebutkan|buatkan? contoh|hitung|"
    r"berapa hasil)\b",
    re.IGNORECASE,
)

# Kata umum pada nama berkas yang tidak khas, diabaikan saat mencocokkan
# pertanyaan dengan nama dokumen terindeks.
KATA_UMUM_BERKAS = {
    "dokumen", "laporan", "file", "berkas", "kelompok", "final",
    "revisi", "baru", "data", "hasil", "tugas",
}


# Menormalkan teks untuk pencocokan nama berkas: huruf kecil, pemisah
# nama berkas (-, _, .) menjadi spasi, spasi ganda dirapikan.
def _normalkan(teks: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[-_.]+", " ", teks.lower())).strip()


# True bila pertanyaan menyebut nama dokumen terindeks, baik nama
# lengkapnya maupun dua kata khas dari nama berkasnya (mis. pertanyaan
# "berapa gap karyawan kopi keranjang" cocok dengan berkas
# "Laporan-Perencanaan-SDM-Kopi-Keranjang-Kelompok-10.pdf").
def _menyebut_dokumen(pertanyaan: str, nama_dokumen: list[str]) -> bool:
    tanya = _normalkan(pertanyaan)
    for nama in nama_dokumen:
        batang = _normalkan(
            re.sub(r"\.(pdf|txt|md|docx)$", "", nama, flags=re.I)
        )
        if batang and batang in tanya:
            return True
        kata_khas = [
            kata for kata in batang.split()
            if len(kata) >= 4 and kata not in KATA_UMUM_BERKAS
        ]
        cocok = sum(1 for kata in kata_khas if re.search(rf"\b{re.escape(kata)}\b", tanya))
        if cocok >= 2:
            return True
    return False


# Memutuskan rute satu pertanyaan mode otomatis: "web", "dokumen",
# atau "chat". Fungsi murni (tanpa jaringan/LLM) agar mudah diuji.
# nama_dokumen adalah daftar dokumen terindeks RAG dan
# dokumen_terakhir nama unggahan terakhir, bila ada.
def tentukan_rute(
    pertanyaan: str,
    nama_dokumen: list[str] | None = None,
    dokumen_terakhir: str | None = None,
) -> str:
    teks = pertanyaan.strip()
    nama_dokumen = nama_dokumen or []
    ada_dokumen = bool(nama_dokumen or dokumen_terakhir)
    edukasi = bool(POLA_EDUKASI.search(teks))
    waktu_berubah = bool(POLA_WAKTU_BERUBAH.search(teks)) and bool(
        POLA_KATA_TANYA.search(teks)
    )

    # Permintaan eksplisit mencari di internet selalu menang.
    if POLA_WEB_EKSPLISIT.search(teks):
        return RUTE_WEB

    # Rujukan dokumen yang kuat: "dokumen ini", nama berkas terindeks,
    # atau unggahan. Pertanyaan edukasi generik ("jelaskan isi
    # dokumen") tanpa rujukan "ini"/nama berkas tetap chat biasa.
    menyebut_berkas = _menyebut_dokumen(teks, nama_dokumen)
    rujukan_kuat = bool(POLA_RUJUKAN_DOKUMEN.search(teks)) or menyebut_berkas
    if ada_dokumen and rujukan_kuat and (
        menyebut_berkas or not edukasi or " ini" in teks.lower()
    ):
        return RUTE_DOKUMEN

    # Rujukan isi sangat pendek sesudah unggah ("isi nya apa saja",
    # "isinya apa?", "ringkas"): hanya rujukan dokumen bila memang
    # ada dokumen terakhir yang diunggah. Tanpa konteks unggahan,
    # frasa yang sama tetap chat biasa agar tidak salah rute.
    if dokumen_terakhir and POLA_RUJUKAN_ISI_TERAKHIR.search(teks):
        return RUTE_DOKUMEN

    # Penjelasan konsep umum tanpa penanda waktu berubah: chat biasa,
    # walau menyebut kata topik seperti "berita" atau "harga".
    if edukasi and not waktu_berubah:
        return RUTE_CHAT

    # Rujukan dokumen sedang ("menurut laporan", "di dalam dokumen")
    # menang atas sinyal web, karena pengguna jelas menunjuk dokumen.
    if ada_dokumen and POLA_DOKUMEN.search(teks):
        return RUTE_DOKUMEN

    # Data terbaru/eksternal: penanda waktu berubah disertai kata
    # tanya, atau topik yang jawabannya berubah dari waktu ke waktu.
    if waktu_berubah or POLA_WEB_TOPIK.search(teks):
        return RUTE_WEB

    # Pertanyaan lanjutan sesudah unggah dokumen.
    if dokumen_terakhir and POLA_LANJUTAN_DOKUMEN.search(teks):
        return RUTE_DOKUMEN

    return RUTE_CHAT


# Memastikan daftar dokumen terindeks diketahui sebelum memutuskan
# rute: indeks dibangun malas, jadi bila belum termuat dan pertanyaan
# berbau dokumen, muat dulu. Kegagalan memuat tidak boleh menjatuhkan
# chat — rute tinggal diputuskan tanpa daftar dokumen.
def _daftar_dokumen(pertanyaan: str) -> tuple[list[str], str | None]:
    if layanan_rag.indeks is None and re.search(
        r"\b(dokumen|laporan|berkas|file|unggah)\b|\bisi\s*nya\b",
        pertanyaan,
        re.IGNORECASE,
    ):
        try:
            layanan_rag.muat_ulang()
        except Exception:
            pass
    return layanan_rag.nama_dokumen, layanan_rag.dokumen_terakhir


# Menjawab satu pesan chat mode otomatis sesuai rute terpilih.
# Mengembalikan dict {reply, mode, rute, sumber_web, sumber_dokumen};
# sumber hanya terisi pada rute web/dokumen, sama seperti mode chip.
# Kegagalan Tavily tidak menjadi error 500: jawaban jatuh kembali ke
# LLM biasa dengan catatan jujur bahwa pencarian webnya gagal.
def jawab_chat_otomatis(pesan: str, history: list[dict] | None = None) -> dict:
    nama_dokumen, dokumen_terakhir = _daftar_dokumen(pesan)
    rute = tentukan_rute(pesan, nama_dokumen, dokumen_terakhir)
    hasil = {
        "reply": "",
        "mode": "llm",
        "rute": rute,
        "sumber_web": [],
        "sumber_dokumen": [],
    }

    if rute == RUTE_WEB:
        try:
            data = layanan_search.jawab_pencarian(pesan[:MAKS_KARAKTER_WEB])
        except SearchError:
            balasan, mode = llm.generate_reply(pesan, history=history)
            hasil["rute"] = RUTE_CHAT
            hasil["mode"] = mode
            hasil["reply"] = (
                "Pencarian web sedang bermasalah, jadi jawaban ini dari "
                f"pengetahuan saya dan mungkin belum terbaru.\n\n{balasan}"
            )
            return hasil
        hasil["reply"] = data["answer"]
        hasil["mode"] = data["mode"]
        hasil["sumber_web"] = data["sources"]
        return hasil

    if rute == RUTE_DOKUMEN:
        data = layanan_rag.jawab(pesan, top_k=5)
        hasil["reply"] = data["jawaban"]
        hasil["mode"] = data["mode"]
        hasil["sumber_dokumen"] = data["sumber"]
        return hasil

    balasan, mode = llm.generate_reply(pesan, history=history)
    hasil["reply"] = balasan
    hasil["mode"] = mode
    return hasil
