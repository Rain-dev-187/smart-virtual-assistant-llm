"""Endpoint integrasi Google Calendar.

Alur: GET /calendar/auth-url -> user setuju di Google -> Google kembali ke
GET /calendar/callback -> token tersimpan -> GET/POST /calendar/events
memakai token itu. Route events dilindungi X-API-Key seperti route chat;
auth-url dan callback tidak, karena callback datang dari redirect browser
Google (bukan dari frontend kita).
"""

from fastapi import APIRouter, Depends, HTTPException

from app.api.deps import require_api_key
from app.db import calendar_store as store
from app.schemas.calendar import (
    AuthUrlResponse,
    CallbackResponse,
    CreateEventRequest,
    CreateEventResponse,
    EventListResponse,
)
from app.services import calendar_google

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


@router.get("/calendar/auth-url", response_model=AuthUrlResponse)
def auth_url(email: str):
    """Bangun URL persetujuan Google untuk email user yang akan dihubungkan."""
    _wajib_konfigurasi()
    return AuthUrlResponse(url=calendar_google.build_auth_url(email))


@router.get("/calendar/callback", response_model=CallbackResponse)
def callback(code: str, state: str):
    """Tukar code dari Google menjadi refresh_token, lalu simpan per email (state)."""
    _wajib_konfigurasi()
    try:
        tokens = calendar_google.exchange_code(code, state=state)
    except Exception as exc:  # code kedaluwarsa/ditolak Google
        raise HTTPException(
            status_code=400,
            detail=f"Penukaran kode otorisasi gagal: {exc}",
        ) from exc
    if not tokens.get("refresh_token"):
        raise HTTPException(
            status_code=400,
            detail=(
                "Google tidak memberikan refresh token. "
                "Cabut akses VITY di akun Google lalu hubungkan ulang."
            ),
        )
    store.save_credential(state, tokens["refresh_token"])
    return CallbackResponse(
        connected=True,
        email=state,
        message="Kalender berhasil dihubungkan.",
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
