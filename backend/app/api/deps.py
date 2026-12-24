"""Dependency autentikasi sederhana: API key lewat header X-API-Key.

Cara pakai: isi API_KEY di file .env, lalu setiap request harus menyertakan
header  X-API-Key: <isi API_KEY>.

Kalau API_KEY di .env masih kosong, auth dimatikan (mode dev) supaya anggota
tim bisa langsung mencoba tanpa setup tambahan.
"""

import hmac

from fastapi import Header, HTTPException

from app.core.config import settings
from app.db import auth_store
from app.services.auth import decode_access_token


# Penjaga endpoint: menolak request yang header X-API-Key-nya salah (mode dev bila API_KEY kosong).
def require_api_key(x_api_key: str | None = Header(default=None)) -> None:
    if not settings.api_key:
        return  # mode dev: auth mati
    # Perbandingan constant-time agar waktu respons tidak membocorkan kunci.
    if not hmac.compare_digest(x_api_key or "", settings.api_key):
        raise HTTPException(
            status_code=401,
            detail="API key salah atau hilang. Kirim header X-API-Key.",
        )


# Penjaga endpoint berbasis user: membaca header Authorization: Bearer <JWT>
# hasil login dan mengembalikan data user pemilik token (401 bila tidak valid).
def get_current_user(
    authorization: str | None = Header(default=None),
) -> auth_store.UserRecord:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=401,
            detail="Token login tidak ada. Kirim header Authorization: Bearer <token>.",
        )
    user_id = decode_access_token(authorization.removeprefix("Bearer ").strip())
    if user_id is None:
        raise HTTPException(
            status_code=401, detail="Token login tidak valid atau sudah kedaluwarsa."
        )
    user = auth_store.find_user_by_id(user_id)
    if user is None:
        raise HTTPException(status_code=401, detail="User pemilik token tidak ditemukan.")
    return user
