"""Model database kredensial Google per layanan (Drive, Gmail).

Satu tabel:
- google_credentials : refresh_token OAuth Google milik tiap user untuk
  tiap layanan (satu baris per pasangan email + layanan, mis. "drive"
  atau "gmail"). Kalender tetap memakai tabel calendar_credentials yang
  sudah ada; tabel ini memperluas pola yang sama ke layanan lain.

Base memakai Base yang sama dengan model avatar, jadi tabel ini ikut
dibuat oleh create_all di main.py saat server start.
"""

from datetime import UTC, datetime

from sqlalchemy import DateTime, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.models.avatar import Base


# Waktu saat ini (UTC) untuk isian otomatis kolom tanggal.
def _now():
    return datetime.now(UTC)


class GoogleCredential(Base):
    __tablename__ = "google_credentials"
    __table_args__ = (
        UniqueConstraint("user_email", "service", name="uq_google_email_service"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_email: Mapped[str] = mapped_column(String(255), index=True)
    # Nama layanan: "drive" atau "gmail" (Kalender di tabel terpisah).
    service: Mapped[str] = mapped_column(String(50), index=True)
    # TODO keamanan: sama seperti calendar_credentials, refresh_token
    # masih teks polos; enkripsi sebelum produksi.
    refresh_token: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_now
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_now, onupdate=_now
    )
