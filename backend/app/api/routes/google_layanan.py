"""Pembantu bersama rute layanan Google (Drive, Gmail).

Status, auth-url, dan putuskan koneksi polanya sama untuk tiap layanan
(mengikuti rute Kalender); yang berbeda hanya nama layanan, modul
servisnya, dan endpoint daftar datanya. Callback OAuth-nya satu pintu
di rute Kalender (redirect URI yang sudah terdaftar), dibedakan lewat
parameter state — lihat app.services.google_oauth.
"""

from fastapi import HTTPException

from app.db import google_store as store
from app.schemas.google import StatusResponse
from app.services import google_oauth


# Pesan seragam saat kredensial OAuth Google belum diatur di .env.
def pesan_belum_diatur(nama_tampil: str) -> str:
    return (
        f"Integrasi {nama_tampil} belum aktif: isi GOOGLE_CLIENT_ID dan "
        "GOOGLE_CLIENT_SECRET di .env terlebih dahulu."
    )


# Menolak request dengan 503 yang jelas bila OAuth Google belum diatur.
def wajib_konfigurasi(nama_tampil: str) -> None:
    if not google_oauth.google_configured():
        raise HTTPException(status_code=503, detail=pesan_belum_diatur(nama_tampil))


# Status jujur satu layanan untuk frontend (tanpa X-API-Key, seperti
# status Kalender: isinya hanya dua boolean, tidak ada data yang bocor).
def status_layanan(layanan: str, email: str) -> StatusResponse:
    connected = bool(email) and store.get_credential(email, layanan) is not None
    return StatusResponse(
        configured=google_oauth.google_configured(),
        connected=connected,
        email=email,
    )


# Mengambil kredensial satu layanan; 404 bila user belum menghubungkannya.
def wajib_kredensial(layanan: str, nama_tampil: str, email: str):
    credential = store.get_credential(email, layanan)
    if credential is None:
        raise HTTPException(
            status_code=404,
            detail=(
                f"{nama_tampil} untuk {email} belum terhubung. "
                f"Hubungkan dulu lewat /api/{layanan}/auth-url."
            ),
        )
    return credential
