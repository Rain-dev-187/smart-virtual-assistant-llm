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
"""

from openai import APIError, OpenAI

from app.core.config import settings

# Pesan yang dikembalikan bila model menjawab kosong atau API gagal.
# Teksnya menjelaskan penyebabnya dan menyarankan langkah berikutnya.
PESAN_BALASAN_KOSONG = (
    "Mercury mengembalikan balasan kosong untuk pesan ini. "
    "Coba kirim ulang dengan pesan yang lebih pendek, "
    "atau potong kode yang ditempel menjadi beberapa bagian."
)

PESAN_API_GAGAL = (
    "Layanan LLM sedang bermasalah, jadi pesanmu belum bisa dijawab. "
    "Coba kirim ulang sebentar lagi."
)


# True bila kunci API dan nama model LLM sudah terisi di .env.
def _llm_configured() -> bool:
    return bool(settings.llm_api_key) and bool(settings.llm_model)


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
    try:
        resp = client.chat.completions.create(
            model=settings.llm_model,
            messages=[
                {
                    "role": "system",
                    "content": "Kamu asisten virtual yang membantu dan menjawab dengan ringkas.",
                },
                *context,
                {"role": "user", "content": message},
            ],
            max_tokens=512,
        )
    except APIError:
        # Gangguan jaringan/API tidak boleh meledak menjadi HTTP 500.
        return PESAN_API_GAGAL, "error"

    # Model kadang menjawab dengan isi kosong, terutama untuk pesan
    # panjang berisi kode — jangan teruskan balasan kosong ke frontend.
    isi = (resp.choices[0].message.content or "").strip()
    if not isi:
        return PESAN_BALASAN_KOSONG, "error"
    return isi, "llm"
