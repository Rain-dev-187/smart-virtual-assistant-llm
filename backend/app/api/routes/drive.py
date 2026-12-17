"""Endpoint integrasi Google Drive (baca saja).

Alur sama dengan Kalender: GET /drive/auth-url -> user setuju di Google
-> Google kembali ke callback bersama /calendar/callback (state
"drive:<email>") -> token tersimpan per layanan -> GET /drive/files
memakai token itu. Route files dan putuskan dilindungi X-API-Key;
status dan auth-url tidak, sama seperti Kalender.
"""

from fastapi import APIRouter, Depends, HTTPException

from app.api.deps import require_api_key
from app.api.routes import google_layanan
from app.db import google_store as store
from app.schemas.drive import FileListResponse
from app.schemas.google import AuthUrlResponse, CallbackResponse, StatusResponse
from app.services import drive_google

router = APIRouter()

LAYANAN = drive_google.LAYANAN
NAMA_TAMPIL = "Google Drive"


@router.get("/drive/status", response_model=StatusResponse)
def status(email: str = ""):
    """Status jujur integrasi Drive untuk frontend."""
    return google_layanan.status_layanan(LAYANAN, email)


@router.get("/drive/auth-url", response_model=AuthUrlResponse)
def auth_url(email: str):
    """Bangun URL persetujuan Google untuk menghubungkan Drive email ini."""
    google_layanan.wajib_konfigurasi(NAMA_TAMPIL)
    return AuthUrlResponse(url=drive_google.build_auth_url(email))


@router.delete("/drive/credential", response_model=CallbackResponse)
def putuskan(email: str, _auth: None = Depends(require_api_key)):
    """Putuskan koneksi Drive: hapus refresh_token tersimpan milik email."""
    if not store.delete_credential(email, LAYANAN):
        raise HTTPException(
            status_code=404,
            detail=f"{NAMA_TAMPIL} untuk {email} memang belum terhubung.",
        )
    return CallbackResponse(
        connected=False,
        email=email,
        message="Koneksi Google Drive diputuskan.",
    )


@router.get("/drive/files", response_model=FileListResponse)
def list_files(email: str, _auth: None = Depends(require_api_key)):
    """Ambil daftar berkas Drive terbaru milik user."""
    credential = google_layanan.wajib_kredensial(LAYANAN, NAMA_TAMPIL, email)
    try:
        files = drive_google.list_recent_files(credential.refresh_token)
    except Exception as exc:  # token dicabut / Drive API belum diaktifkan
        raise HTTPException(
            status_code=502,
            detail=f"Gagal mengambil berkas dari Google Drive: {exc}",
        ) from exc
    return FileListResponse(email=email, files=files)
