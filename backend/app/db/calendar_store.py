"""Penyimpanan kredensial Google Calendar berbasis database.

Catatan untuk tim:
- Memakai SQLAlchemy lewat engine di app.db.session, jadi databasenya
  mengikuti DATABASE_URL di .env: PostgreSQL untuk produksi, SQLite
  untuk demo lokal tanpa Docker.
- Satu user (email) hanya punya satu baris kredensial; menghubungkan
  ulang kalender akan menimpa refresh_token yang lama.
"""

from __future__ import annotations

from dataclasses import dataclass

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.db.session import SessionLocal
from app.models.calendar import CalendarCredential as CalendarCredentialRow


@dataclass
class CalendarCredential:
    user_email: str
    refresh_token: str


# Mengambil baris kredensial dari database; None bila email belum terdaftar.
def _find_row(db: Session, user_email: str) -> CalendarCredentialRow | None:
    return db.scalars(
        select(CalendarCredentialRow).where(
            CalendarCredentialRow.user_email == user_email
        )
    ).first()


# Mengambil kredensial satu user; None bila user belum menghubungkan kalender.
def get_credential(user_email: str) -> CalendarCredential | None:
    db = SessionLocal()
    try:
        row = _find_row(db, user_email)
        if row is None:
            return None
        return CalendarCredential(
            user_email=row.user_email, refresh_token=row.refresh_token
        )
    finally:
        db.close()


# Menyimpan refresh_token user; menimpa yang lama bila email sudah terdaftar.
def save_credential(user_email: str, refresh_token: str) -> None:
    db = SessionLocal()
    try:
        row = _find_row(db, user_email)
        if row is None:
            db.add(
                CalendarCredentialRow(
                    user_email=user_email, refresh_token=refresh_token
                )
            )
        else:
            row.refresh_token = refresh_token
        db.commit()
    finally:
        db.close()


# Menghapus kredensial satu user (putuskan koneksi); True bila ada yang terhapus.
def delete_credential(user_email: str) -> bool:
    db = SessionLocal()
    try:
        row = _find_row(db, user_email)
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
        db.execute(delete(CalendarCredentialRow))
        db.commit()
    finally:
        db.close()
