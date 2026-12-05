"""Logika keamanan untuk autentikasi user (issue #23).

Isi modul ini:
- Hash password memakai bcrypt lewat passlib (password mentah tidak
  pernah disimpan).
- Kode OTP 6 digit dibuat acak; yang disimpan di database hanya
  hash SHA-256 dari kode+email+purpose.
- Token login memakai JWT (python-jose) yang ditandatangani
  settings.secret_key dengan algoritma HS256, berlaku 24 jam.
"""

import hashlib
import secrets
from datetime import UTC, datetime, timedelta

from jose import JWTError, jwt
from passlib.context import CryptContext

from app.core.config import settings

# Konteks bcrypt untuk hash & verifikasi password.
_pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

# Masa berlaku token login dan kode OTP.
TOKEN_EXPIRE_HOURS = 24
OTP_EXPIRE_MINUTES = 10
OTP_PURPOSE_REGISTER = "register"


# Membuat hash bcrypt dari password mentah untuk disimpan di database.
def hash_password(password: str) -> str:
    return _pwd_context.hash(password)


# Memeriksa password mentah terhadap hash bcrypt yang tersimpan.
def verify_password(password: str, password_hash: str) -> bool:
    return _pwd_context.verify(password, password_hash)


# Membuat kode OTP 6 digit yang acak secara kriptografis (boleh berawalan 0).
def generate_otp_code() -> str:
    return f"{secrets.randbelow(1_000_000):06d}"


# Membuat hash SHA-256 dari kode OTP, diikat ke email dan purpose-nya.
def hash_otp_code(email: str, code: str, purpose: str) -> str:
    raw = f"{email}:{code}:{purpose}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


# Menghitung waktu kedaluwarsa OTP baru (sekarang + 10 menit, UTC).
def otp_expires_at() -> datetime:
    return datetime.now(UTC) + timedelta(minutes=OTP_EXPIRE_MINUTES)


# Memeriksa apakah waktu kedaluwarsa (dari DB) sudah lewat.
def is_expired(expires_at: datetime) -> bool:
    # SQLite tidak menyimpan zona waktu, jadi datetime naif dianggap UTC.
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=UTC)
    return datetime.now(UTC) > expires_at


# Membuat token JWT login: sub = id user, berlaku 24 jam.
def create_access_token(user_id: int, email: str) -> str:
    expire = datetime.now(UTC) + timedelta(hours=TOKEN_EXPIRE_HOURS)
    payload = {"sub": str(user_id), "email": email, "exp": expire}
    return jwt.encode(payload, settings.secret_key, algorithm="HS256")


# Membaca token JWT dan mengembalikan id user di dalamnya; None bila tidak valid.
def decode_access_token(token: str) -> int | None:
    try:
        payload = jwt.decode(token, settings.secret_key, algorithms=["HS256"])
    except JWTError:
        return None
    sub = payload.get("sub")
    if sub is None:
        return None
    try:
        return int(sub)
    except (TypeError, ValueError):
        return None
