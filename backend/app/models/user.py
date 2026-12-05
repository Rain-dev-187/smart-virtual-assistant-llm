"""Model database untuk autentikasi user VITY (issue #23).

Dua tabel:
- users     : akun terdaftar (email unik, password tersimpan sebagai hash)
- otp_codes : kode OTP untuk verifikasi (yang disimpan hash-nya, BUKAN
              kode mentah, supaya bocornya isi tabel tidak membocorkan kode)

Base memakai Base yang sama dengan model avatar/chat, jadi tabel ikut
dibuat oleh create_all di main.py saat server start.
"""

from datetime import UTC, datetime

from sqlalchemy import Boolean, DateTime, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.models.avatar import Base


# Waktu saat ini (UTC) untuk isian otomatis kolom tanggal.
def _now():
    return datetime.now(UTC)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    nama: Mapped[str] = mapped_column(String(128))
    password_hash: Mapped[str] = mapped_column(String(255))
    # False sampai user membuktikan kepemilikan email lewat OTP register.
    is_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_now
    )


class OtpCode(Base):
    __tablename__ = "otp_codes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    email: Mapped[str] = mapped_column(String(255), index=True)
    # Hash SHA-256 dari kode+email+purpose (lihat app.services.auth).
    code_hash: Mapped[str] = mapped_column(String(64))
    purpose: Mapped[str] = mapped_column(String(32), default="register")
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    # True setelah kode berhasil dipakai; kode terpakai tidak bisa dipakai lagi.
    used: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_now
    )
