"""Endpoint integrasi Google Calendar + callback OAuth bersama.

Alur: GET /calendar/auth-url -> user setuju di Google -> Google kembali ke
GET /calendar/callback -> token tersimpan -> GET/POST /calendar/events
memakai token itu. Route events dilindungi X-API-Key seperti route chat;
auth-url dan callback tidak, karena callback datang dari redirect browser
Google (bukan dari frontend kita).

Callback ini juga pintu pulang Drive dan Gmail: satu redirect URI yang
sudah terdaftar di Google Cloud Console cukup untuk semua layanan,
dibedakan lewat parameter state ("drive:<email>", "gmail:<email>";
email polos = Kalender). Lihat app.services.google_oauth.
"""

from urllib.parse import urlencode

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import RedirectResponse

from app.api.deps import require_api_key
from app.core.config import settings
from app.db import calendar_store as store
from app.db import google_store
from app.schemas.calendar import (
    AuthUrlResponse,
    CallbackResponse,
    CreateEventRequest,
    CreateEventResponse,
    EventListResponse,
    StatusResponse,
)
from app.services import calendar_google, drive_google, gmail_google, google_oauth

# Layanan yang callback-nya lewat sini: nama state -> (modul servis,
# nama konektor di query frontend, nama tampil untuk pesan).
LAYANAN_CALLBACK = {
    "calendar": (calendar_google, "kalender", "Kalender"),
    "drive": (drive_google, "drive", "Google Drive"),
    "gmail": (gmail_google, "gmail", "Gmail"),
}

router = APIRouter()

# Pesan seragam saat kredensial OAuth Google belum diatur di .env.
PESAN_BELUM_DIATUR = (
    "Integrasi Google Calendar belum aktif: isi GOOGLE_CLIENT_ID dan "
    "GOOGLE_CLIENT_SECRET di .env terlebih dahulu."
)


# Menolak request dengan 503 yang jelas bila OAuth Google belum diatur.
def _wajib_konfigurasi() -> None:
    if not calendar_google.calendar_configured():
        raise HTTPException(status_code=503, detail=PESAN_BELUM_DIATUR)


# Mengambil kredensial user; 404 bila user belum menghubungkan kalendernya.
def _wajib_kredensial(email: str):
    credential = store.get_credential(email)
    if credential is None:
        raise HTTPException(
            status_code=404,
            detail=(
                f"Kalender untuk {email} belum terhubung. "
                "Hubungkan dulu lewat /api/calendar/auth-url."
            ),
        )
    return credential


@router.get("/calendar/status", response_model=StatusResponse)
def status(email: str = ""):
    """Status jujur integrasi kalender untuk frontend.

    configured=False berarti kredensial OAuth Google belum diisi di .env
    backend (koneksi belum bisa dimulai); connected=True berarti email ini
    sudah punya refresh_token tersimpan. Tanpa email, connected selalu
    False. Endpoint ini tidak butuh X-API-Key, sama seperti auth-url:
    isinya hanya dua boolean, tidak ada data kalender yang bocor.
    """
    connected = bool(email) and store.get_credential(email) is not None
    return StatusResponse(
        configured=calendar_google.calendar_configured(),
        connected=connected,
        email=email,
    )


@router.get("/calendar/auth-url", response_model=AuthUrlResponse)
def auth_url(email: str):
    """Bangun URL persetujuan Google untuk email user yang akan dihubungkan."""
    _wajib_konfigurasi()
    return AuthUrlResponse(url=calendar_google.build_auth_url(email))


# True bila request datang dari navigasi browser (redirect Google),
# bukan panggilan API; browser meminta text/html di header Accept.
def _dari_browser(request: Request) -> bool:
    return "text/html" in request.headers.get("accept", "")


# Mengarahkan browser kembali ke frontend dengan hasil koneksi di query,
# supaya pengguna tidak berhenti di halaman JSON backend.
def _redirect_frontend(
    status_hasil: str, pesan: str = "", konektor: str = "kalender"
) -> RedirectResponse:
    query = {"konektor": konektor, "status": status_hasil}
    if pesan:
        query["pesan"] = pesan
    tujuan = f"{settings.frontend_url.rstrip('/')}?{urlencode(query)}"
    return RedirectResponse(url=tujuan, status_code=302)


@router.get("/calendar/callback", response_model=CallbackResponse)
def callback(request: Request, code: str, state: str):
    """Tukar code dari Google menjadi refresh_token, lalu simpan per email.

    Callback bersama Kalender, Drive, dan Gmail: layanan dibaca dari
    state ("drive:<email>", "gmail:<email>", email polos = Kalender),
    token disimpan ke tabel layanan masing-masing. Browser yang datang
    dari redirect Google diarahkan kembali ke frontend dengan
    ?konektor=<layanan>&status=terhubung|gagal; panggilan API tetap
    menerima JSON seperti sebelumnya.
    """
    layanan, email = google_oauth.baca_state(state)
    servis, konektor, nama_tampil = LAYANAN_CALLBACK[layanan]

    # Kegagalan di browser ditampilkan di frontend; di API tetap HTTP error.
    def gagal(status_code: int, detail: str):
        if _dari_browser(request):
            return _redirect_frontend("gagal", detail, konektor=konektor)
        raise HTTPException(status_code=status_code, detail=detail)

    if not google_oauth.google_configured():
        return gagal(503, PESAN_BELUM_DIATUR)
    try:
        tokens = servis.exchange_code(code, state=state)
    except Exception as exc:  # code kedaluwarsa/ditolak Google
        return gagal(400, f"Penukaran kode otorisasi gagal: {exc}")
    if not tokens.get("refresh_token"):
        return gagal(
            400,
            "Google tidak memberikan refresh token. "
            "Cabut akses VITY di akun Google lalu hubungkan ulang.",
        )
    if layanan == "calendar":
        store.save_credential(email, tokens["refresh_token"])
    else:
        google_store.save_credential(email, layanan, tokens["refresh_token"])
    if _dari_browser(request):
        return _redirect_frontend("terhubung", konektor=konektor)
    return CallbackResponse(
        connected=True,
        email=email,
        message=f"{nama_tampil} berhasil dihubungkan.",
    )


@router.delete("/calendar/credential", response_model=CallbackResponse)
def putuskan(email: str, _auth: None = Depends(require_api_key)):
    """Putuskan koneksi kalender: hapus refresh_token tersimpan milik email."""
    if not store.delete_credential(email):
        raise HTTPException(
            status_code=404,
            detail=f"Kalender untuk {email} memang belum terhubung.",
        )
    return CallbackResponse(
        connected=False,
        email=email,
        message="Koneksi kalender diputuskan.",
    )


@router.get("/calendar/events", response_model=EventListResponse)
def list_events(email: str, _auth: None = Depends(require_api_key)):
    """Ambil event mendatang dari kalender utama user."""
    credential = _wajib_kredensial(email)
    try:
        events = calendar_google.list_upcoming_events(credential.refresh_token)
    except Exception as exc:  # token dicabut / Google API bermasalah
        raise HTTPException(
            status_code=502,
            detail=f"Gagal mengambil event dari Google Calendar: {exc}",
        ) from exc
    return EventListResponse(email=email, events=events)


@router.post("/calendar/events", response_model=CreateEventResponse)
def create_event(req: CreateEventRequest, _auth: None = Depends(require_api_key)):
    """Buat event baru di kalender utama user."""
    credential = _wajib_kredensial(req.email)
    try:
        created = calendar_google.create_event(
            credential.refresh_token, req.summary, req.start, req.end
        )
    except Exception as exc:  # format waktu ditolak / Google API bermasalah
        raise HTTPException(
            status_code=502,
            detail=f"Gagal membuat event di Google Calendar: {exc}",
        ) from exc
    return CreateEventResponse(**created)
