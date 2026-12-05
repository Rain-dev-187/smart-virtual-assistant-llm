"""Penyimpanan user dan kode OTP berbasis database (issue #23).

Pola sama seperti app.db.chat_store: tiap fungsi membuka sesi lewat
SessionLocal, commit bila menulis, lalu menutupnya. Fungsi baca
mengembalikan dataclass salinan (bukan objek ORM) supaya aman dipakai
setelah sesi ditutup.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime

from sqlalchemy import delete, select

from app.db.session import SessionLocal
from app.models.user import OtpCode, User


@dataclass
class UserRecord:
    """Salinan data satu user, aman dipakai di luar sesi database."""

    id: int
    email: str
    nama: str
    password_hash: str
    is_verified: bool
    created_at: datetime


@dataclass
class OtpRecord:
    """Salinan data satu kode OTP, aman dipakai di luar sesi database."""

    id: int
    email: str
    code_hash: str
    purpose: str
    expires_at: datetime
    used: bool


# Mengubah baris User (ORM) menjadi UserRecord sebelum sesi ditutup.
def _to_user_record(row: User) -> UserRecord:
    return UserRecord(
        id=row.id,
        email=row.email,
        nama=row.nama,
        password_hash=row.password_hash,
        is_verified=row.is_verified,
        created_at=row.created_at,
    )


# Mengubah baris OtpCode (ORM) menjadi OtpRecord sebelum sesi ditutup.
def _to_otp_record(row: OtpCode) -> OtpRecord:
    return OtpRecord(
        id=row.id,
        email=row.email,
        code_hash=row.code_hash,
        purpose=row.purpose,
        expires_at=row.expires_at,
        used=row.used,
    )


# Mencari user berdasarkan email; None bila email belum terdaftar.
def find_user_by_email(email: str) -> UserRecord | None:
    db = SessionLocal()
    try:
        row = db.scalars(select(User).where(User.email == email)).first()
        return _to_user_record(row) if row is not None else None
    finally:
        db.close()


# Mencari user berdasarkan id (dipakai dependency token JWT); None bila tidak ada.
def find_user_by_id(user_id: int) -> UserRecord | None:
    db = SessionLocal()
    try:
        row = db.get(User, user_id)
        return _to_user_record(row) if row is not None else None
    finally:
        db.close()


# Menyimpan user baru (password sudah dalam bentuk hash) dan mengembalikan datanya.
def create_user(email: str, nama: str, password_hash: str) -> UserRecord:
    db = SessionLocal()
    try:
        row = User(email=email, nama=nama, password_hash=password_hash)
        db.add(row)
        db.commit()
        return _to_user_record(row)
    finally:
        db.close()


# Menandai user sebagai terverifikasi (dipanggil setelah OTP register cocok).
def mark_user_verified(email: str) -> None:
    db = SessionLocal()
    try:
        row = db.scalars(select(User).where(User.email == email)).first()
        if row is not None:
            row.is_verified = True
            db.commit()
    finally:
        db.close()


# Menyimpan satu kode OTP (dalam bentuk hash) beserta waktu kedaluwarsanya.
def save_otp(email: str, code_hash: str, purpose: str, expires_at: datetime) -> None:
    db = SessionLocal()
    try:
        db.add(
            OtpCode(
                email=email,
                code_hash=code_hash,
                purpose=purpose,
                expires_at=expires_at,
            )
        )
        db.commit()
    finally:
        db.close()


# Mengambil kode OTP aktif terbaru untuk email+purpose (belum terpakai); None bila tidak ada.
def find_active_otp(email: str, purpose: str) -> OtpRecord | None:
    db = SessionLocal()
    try:
        row = db.scalars(
            select(OtpCode)
            .where(
                OtpCode.email == email,
                OtpCode.purpose == purpose,
                OtpCode.used.is_(False),
            )
            .order_by(OtpCode.id.desc())
        ).first()
        return _to_otp_record(row) if row is not None else None
    finally:
        db.close()


# Menandai satu kode OTP sebagai sudah terpakai agar tidak bisa dipakai ulang.
def mark_otp_used(otp_id: int) -> None:
    db = SessionLocal()
    try:
        row = db.get(OtpCode, otp_id)
        if row is not None:
            row.used = True
            db.commit()
    finally:
        db.close()


def reset_store() -> None:
    """Kosongkan semua user dan OTP. Dipakai oleh test supaya tiap test mulai bersih."""
    db = SessionLocal()
    try:
        db.execute(delete(OtpCode))
        db.execute(delete(User))
        db.commit()
    finally:
        db.close()
