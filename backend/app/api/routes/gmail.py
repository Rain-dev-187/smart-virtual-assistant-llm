"""Endpoint integrasi Gmail (baca saja, tidak mengirim email).

Alur sama dengan Kalender: GET /gmail/auth-url -> user setuju di Google
-> Google kembali ke callback bersama /calendar/callback (state
"gmail:<email>") -> token tersimpan per layanan -> GET /gmail/messages
memakai token itu. Route messages dan putuskan dilindungi X-API-Key;
status dan auth-url tidak, sama seperti Kalender.
"""

from fastapi import APIRouter, Depends, HTTPException

from app.api.deps import require_api_key
from app.api.routes import google_layanan
from app.db import google_store as store
from app.schemas.gmail import MessageListResponse
from app.schemas.google import AuthUrlResponse, CallbackResponse, StatusResponse
from app.services import gmail_google

router = APIRouter()

LAYANAN = gmail_google.LAYANAN
NAMA_TAMPIL = "Gmail"


@router.get("/gmail/status", response_model=StatusResponse)
def status(email: str = ""):
    """Status jujur integrasi Gmail untuk frontend."""
    return google_layanan.status_layanan(LAYANAN, email)


@router.get("/gmail/auth-url", response_model=AuthUrlResponse)
def auth_url(email: str):
    """Bangun URL persetujuan Google untuk menghubungkan Gmail email ini."""
    google_layanan.wajib_konfigurasi(NAMA_TAMPIL)
    return AuthUrlResponse(url=gmail_google.build_auth_url(email))


@router.delete("/gmail/credential", response_model=CallbackResponse)
def putuskan(email: str, _auth: None = Depends(require_api_key)):
    """Putuskan koneksi Gmail: hapus refresh_token tersimpan milik email."""
    if not store.delete_credential(email, LAYANAN):
        raise HTTPException(
            status_code=404,
            detail=f"{NAMA_TAMPIL} untuk {email} memang belum terhubung.",
        )
    return CallbackResponse(
        connected=False,
        email=email,
        message="Koneksi Gmail diputuskan.",
    )


@router.get("/gmail/messages", response_model=MessageListResponse)
def list_messages(email: str, _auth: None = Depends(require_api_key)):
    """Ambil daftar email terbaru di kotak masuk user."""
    credential = google_layanan.wajib_kredensial(LAYANAN, NAMA_TAMPIL, email)
    try:
        messages = gmail_google.list_recent_messages(credential.refresh_token)
    except Exception as exc:  # token dicabut / Gmail API belum diaktifkan
        raise HTTPException(
            status_code=502,
            detail=f"Gagal mengambil email dari Gmail: {exc}",
        ) from exc
    return MessageListResponse(email=email, messages=messages)
