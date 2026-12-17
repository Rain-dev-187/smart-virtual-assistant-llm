"""Penyimpanan kredensial Google per layanan (Drive, Gmail) berbasis database.

Pola yang sama dengan app.db.calendar_store, digeneralisasi: satu user
(email) punya satu baris kredensial per layanan, jadi menghubungkan
Drive tidak menimpa token Gmail dan sebaliknya. Database mengikuti
DATABASE_URL di .env lewat engine di app.db.session.
"""

from __future__ import annotations

from dataclasses import dataclass

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.db.session import SessionLocal
from app.models.google_credential import GoogleCredential as GoogleCredentialRow


@dataclass
class GoogleCredential:
    user_email: str
    service: str
    refresh_token: str


# Mengambil baris kredensial satu layanan; None bila belum terdaftar.
def _find_row(
    db: Session, user_email: str, service: str
) -> GoogleCredentialRow | None:
    return db.scalars(
        select(GoogleCredentialRow).where(
            GoogleCredentialRow.user_email == user_email,
            GoogleCredentialRow.service == service,
        )
    ).first()


# Mengambil kredensial satu layanan milik user; None bila belum terhubung.
def get_credential(user_email: str, service: str) -> GoogleCredential | None:
    db = SessionLocal()
    try:
        row = _find_row(db, user_email, service)
        if row is None:
            return None
        return GoogleCredential(
            user_email=row.user_email,
            service=row.service,
            refresh_token=row.refresh_token,
        )
    finally:
        db.close()


# Menyimpan refresh_token satu layanan; menimpa yang lama bila sudah ada.
def save_credential(user_email: str, service: str, refresh_token: str) -> None:
    db = SessionLocal()
    try:
        row = _find_row(db, user_email, service)
        if row is None:
            db.add(
                GoogleCredentialRow(
                    user_email=user_email,
                    service=service,
                    refresh_token=refresh_token,
                )
            )
        else:
            row.refresh_token = refresh_token
        db.commit()
    finally:
        db.close()


# Menghapus kredensial satu layanan (putuskan koneksi); True bila terhapus.
def delete_credential(user_email: str, service: str) -> bool:
    db = SessionLocal()
    try:
        row = _find_row(db, user_email, service)
        if row is None:
            return False
        db.delete(row)
        db.commit()
        return True
    finally:
        db.close()


def reset_store() -> None:
    """Kosongkan semua kredensial. Dipakai oleh test supaya tiap test mulai bersih."""
    db = SessionLocal()
    try:
        db.execute(delete(GoogleCredentialRow))
        db.commit()
    finally:
        db.close()
