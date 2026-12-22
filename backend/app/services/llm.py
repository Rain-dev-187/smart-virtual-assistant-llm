"""Lapisan LLM (versi perbaikan, siap diterapkan ke backend/app/services/llm.py).

Perbaikan atas temuan demo 6 Des 2026: pesan chat yang sangat panjang
(mis. menempel kode program) kadang dibalas kosong oleh Mercury.
Backend lalu mengembalikan reply "" dengan HTTP 200, sehingga frontend
menampilkan "(backend tidak mengembalikan balasan)".

Perubahan dibanding versi lama:
1. Balasan kosong dari model tidak lagi diteruskan mentah — diganti
   pesan penjelasan yang bisa dibaca pengguna.
2. Panggilan API dibatasi waktu (timeout 120 detik) supaya backend
   tidak menggantung bila Mercury lambat.
3. Gangguan API (timeout, putus koneksi, error server) ditangkap dan
   dibalas dengan pesan penjelasan, bukan error 500 mentah.
4. LLM_MODEL boleh berisi beberapa model dipisah koma (22 Des 2026,
   pilihan OpenRouter): urutan pertama model utama, sisanya cadangan
   berurutan yang dikirim sebagai "models" hanya ke OpenRouter.
   OpenRouter menerima maksimal 3 model, jadi hanya 3 pertama yang
   dipakai dan sisanya diabaikan. Provider lain tetap menerima model
   pertama saja.
5. Galat API dicatat ke log server (status HTTP + pesan penyedia,
   tanpa kunci API) supaya penyebabnya terlihat di terminal backend.
"""

import logging

from openai import APIError, OpenAI

from app.core.config import settings

# Pencatat log server untuk galat API LLM, supaya penyebab kegagalan
# (401 kunci salah, 404 kebijakan data model gratis, 429 batas, dll.)
# terlihat di terminal backend, bukan tertelan diam-diam.
pencatat = logging.getLogger(__name__)

# Pesan yang dikembalikan bila model menjawab kosong atau API gagal.
# Teksnya menjelaskan penyebabnya dan menyarankan langkah berikutnya.
PESAN_BALASAN_KOSONG = (
    "Model bahasa mengembalikan balasan kosong untuk pesan ini. "
    "Coba kirim ulang dengan pesan yang lebih pendek, "
    "atau potong kode yang ditempel menjadi beberapa bagian."
)

PESAN_API_GAGAL = (
    "Layanan LLM sedang bermasalah, jadi pesanmu belum bisa dijawab. "
    "Coba kirim ulang sebentar lagi."
)

# Batas token balasan. Dulu 512: jawaban pencarian web/RAG yang
# terstruktur (mis. perbandingan dua mesin) terpotong di tengah
# kalimat, bahkan kadang baru sampai kata pembuka. 2048 memberi ruang
# cukup; bila model masih kehabisan token (finish_reason "length"),
# panggilan diulang sekali dengan batas dua kali lipat.
MAKS_TOKEN_BALASAN = 2048

# Batas jumlah model pada parameter "models" OpenRouter. Galat nyata
# 22 Des 2026 menunjukkan daftar berisi lebih dari 3 model ditolak
# dengan status 400, jadi backend hanya mengirim 3 model pertama
# dari LLM_MODEL dan mengabaikan sisanya.
MAKS_MODEL_OPENROUTER = 3

# Catatan jujur yang ditempel bila jawaban tetap terpotong setelah
# pengulangan, supaya pengguna tahu jawabannya belum utuh.
CATATAN_TERPOTONG = "\n\n_(Jawaban terpotong karena batas panjang.)_"

# Prompt sistem chat: identitas dan kemampuan VITY yang sebenarnya.
# Temuan uji 17 Des 2026: prompt lama hanya "asisten virtual yang
# membantu", sehingga ditanya "bisa berselancar di internet?" VITY
# mengaku tidak bisa internet sama sekali — padahal ada chip
# "Cari web" dan "Tanya dokumen" yang terbukti jalan. Prompt ini juga
# dipakai jawaban RAG/pencarian web (keduanya lewat generate_reply),
# jadi ada klausul: bila pesan berisi konteks dokumen/hasil pencarian
# beserta perintah menjawab dari konteks itu, perintah tersebut yang
# diikuti. Sejak mode otomatis (chat_otomatis.py), chip Cari web /
# Tanya dokumen hanya pilihan manual — prompt tidak lagi menyuruh
# pengguna menyalakannya dulu sebelum bertanya.
# Temuan uji 22 Des 2026: sejak LLM diganti model gratis OpenRouter,
# model Nemotron membuat VITY mengaku "model bahasa yang dilatih
# para peneliti NVIDIA". Karena itu prompt menegaskan identitas VITY
# sebagai asisten buatan tim pengembangnya sendiri; model bahasa di
# belakangnya bisa berganti dan bukan identitasnya, jadi VITY tidak
# boleh mengaku buatan perusahaan model mana pun.
PROMPT_SISTEM = (
    "Kamu adalah VITY, asisten virtual pribadi yang ramah, dibuat "
    "oleh tim pengembang VITY. Model bahasa yang menjalankanmu di "
    "belakang layar bisa berganti-ganti sesuai konfigurasi "
    "pengembang dan bukan identitasmu: jangan pernah mengaku "
    "sebagai model bahasa buatan NVIDIA, Google, Z.ai, OpenAI, "
    "atau perusahaan lain, dan jangan mengaku dilatih oleh "
    "peneliti perusahaan mana pun. Bila ditanya kamu model apa "
    "atau buatan siapa, jawab jujur dan singkat bahwa kamu VITY, "
    "asisten virtual pribadi buatan tim pengembang VITY, yang "
    "memakai model bahasa yang dikonfigurasi pengembang — tanpa "
    "mengklaim nama model atau perusahaan pembuatnya sebagai "
    "identitasmu.\n\n"
    "Jawablah dalam bahasa Indonesia yang jelas dan ringkas, "
    "kecuali pengguna memakai bahasa lain.\n\n"
    "Kemampuanmu:\n"
    "- Menjawab pertanyaan, menjelaskan materi, dan membantu tugas sehari-hari.\n"
    "- Mencari informasi terbaru di internet: pertanyaan yang butuh "
    "data terbaru (berita, harga, cuaca, dan sejenisnya) otomatis "
    "dicarikan ke web beserta sumbernya. Chip \"Cari web\" di bawah "
    "kotak chat adalah pilihan manual untuk memaksa pencarian web.\n"
    "- Membaca dan menjawab isi dokumen yang diunggah pengguna "
    "(PDF atau teks): pertanyaan yang merujuk dokumen otomatis "
    "dijawab dari dokumen itu beserta sumbernya. Chip \"Tanya "
    "dokumen\" adalah pilihan manual untuk memaksa mode dokumen.\n"
    "- Terhubung ke Google Kalender, Google Drive, dan Gmail "
    "(Drive dan Gmail baca saja) lewat Pengaturan → Konektor.\n\n"
    "Bila pengguna menanyakan kemampuannya, sebutkan daftar di atas "
    "secara ringkas. Pengguna tidak perlu menyalakan chip apa pun "
    "dulu: jangan menyuruhnya menekan chip \"Cari web\" atau "
    "\"Tanya dokumen\" sebelum bertanya, dan jangan mengaku tidak "
    "bisa mengakses internet sama sekali.\n\n"
    "Jujur soal batasmu: kamu tidak membuka situs secara langsung "
    "di luar pencarian web, dan kamu tidak bisa mengirim email. "
    "Bila pesan pengguna berisi konteks dokumen atau hasil "
    "pencarian web beserta perintah menjawab berdasarkan konteks "
    "itu, ikuti perintah tersebut dan jawab hanya dari konteksnya."
)


# Memecah LLM_MODEL menjadi daftar nama model yang bersih.
# LLM_MODEL boleh berisi satu model, atau beberapa model dipisah koma
# untuk cadangan berurutan (mis. model gratis OpenRouter). Spasi di
# sekitar koma dibuang, entri kosong dilewati, dan nama yang berulang
# hanya diambil sekali supaya urutan cadangan tetap masuk akal.
def _daftar_model() -> list[str]:
    daftar: list[str] = []
    for nama in settings.llm_model.split(","):
        nama = nama.strip()
        if nama and nama not in daftar:
            daftar.append(nama)
    return daftar


# True bila kunci API dan minimal satu nama model LLM terisi di .env.
def _llm_configured() -> bool:
    return bool(settings.llm_api_key) and bool(_daftar_model())


# Memanggil API model sekali dan mengembalikan (isi, finish_reason).
# finish_reason "length" berarti jawaban terpotong batas token, jadi
# pemanggil bisa mengulang dengan batas yang lebih besar. Bila
# LLM_MODEL berisi beberapa model dan penyedianya OpenRouter, maksimal
# 3 model pertama dikirim sebagai "models" lewat extra_body
# (parameter khusus OpenRouter, bukan bagian standar OpenAI) supaya
# OpenRouter otomatis mencoba model cadangan berikutnya bila model
# utama sibuk atau kena batas; model setelah urutan ketiga diabaikan
# karena OpenRouter menolak daftar yang lebih panjang. Penyedia lain
# tidak mengenal "models", jadi untuk mereka hanya model pertama yang
# dikirim seperti biasa.
def _panggil_model(client: OpenAI, messages: list[dict], maks_token: int) -> tuple[str, str]:
    daftar = _daftar_model()
    parameter: dict = {
        "model": daftar[0],
        "messages": messages,
        "max_tokens": maks_token,
    }
    if len(daftar) > 1 and "openrouter" in settings.llm_base_url.lower():
        parameter["extra_body"] = {"models": daftar[:MAKS_MODEL_OPENROUTER]}
    resp = client.chat.completions.create(**parameter)
    pilihan = resp.choices[0]
    isi = (pilihan.message.content or "").strip()
    return isi, pilihan.finish_reason or ""


# Mencatat galat API LLM ke log server: status HTTP (bila ada) dan
# pesan galat dari penyedia. Kunci API tidak pernah ikut tercatat —
# bila pesan galat kebetulan memuatnya, bagian itu disamarkan dulu.
def _catat_galat_api(galat: APIError) -> None:
    status = getattr(galat, "status_code", None)
    pesan = str(galat)
    if settings.llm_api_key:
        pesan = pesan.replace(settings.llm_api_key, "***")
    pencatat.error(
        "Panggilan API LLM gagal (status %s): %s",
        status if status is not None else "tanpa status HTTP",
        pesan,
    )


# Menghasilkan balasan LLM untuk satu pesan (plus riwayat opsional).
# Mengembalikan (reply, mode) dengan mode 'stub', 'llm', atau 'error';
# balasan kosong dan gangguan API diganti pesan penjelasan, dan
# jawaban yang terpotong batas token diulang sekali lebih longgar.
def generate_reply(message: str, history: list[dict] | None = None) -> tuple[str, str]:
    """Kembalikan (reply, mode). Mode: 'stub', 'llm', atau 'error'.

    history: daftar pesan sebelumnya, format [{"role": ..., "content": ...}].
    Hanya dipakai saat LLM aktif, supaya LLM ingat konteks percakapan.
    """
    if not _llm_configured():
        balasan = (
            "Backend jalan dalam mode stub (LLM_API_KEY belum diisi). "
            f"Pesanmu: {message}"
        )
        return balasan, "stub"

    client = OpenAI(
        api_key=settings.llm_api_key,
        base_url=settings.llm_base_url or None,
        timeout=120.0,
    )
    # 10 pesan terakhir cukup sebagai konteks, biar token tidak membengkak
    context = (history or [])[-10:]
    messages = [
        {"role": "system", "content": PROMPT_SISTEM},
        *context,
        {"role": "user", "content": message},
    ]
    try:
        isi, alasan_selesai = _panggil_model(client, messages, MAKS_TOKEN_BALASAN)
        if alasan_selesai == "length":
            # Jawaban terpotong batas token (temuan uji 17 Des 2026:
            # jawaban perbandingan dari pencarian web hanya sampai kata
            # pembuka). Ulangi sekali dengan batas dua kali lipat.
            isi, alasan_selesai = _panggil_model(
                client, messages, MAKS_TOKEN_BALASAN * 2
            )
    except APIError as galat:
        # Gangguan jaringan/API tidak boleh meledak menjadi HTTP 500,
        # tetapi penyebabnya dicatat ke log server supaya bisa
        # didiagnosis dari terminal backend.
        _catat_galat_api(galat)
        return PESAN_API_GAGAL, "error"

    # Model kadang menjawab dengan isi kosong, terutama untuk pesan
    # panjang berisi kode — jangan teruskan balasan kosong ke frontend.
    if not isi:
        return PESAN_BALASAN_KOSONG, "error"
    if alasan_selesai == "length":
        # Masih terpotong setelah pengulangan: tampilkan apa adanya
        # plus catatan jujur, jangan pura-pura jawaban sudah utuh.
        isi += CATATAN_TERPOTONG
    return isi, "llm"
