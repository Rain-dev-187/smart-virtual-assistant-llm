"""Model database untuk integrasi Google Calendar VITY.

Satu tabel:
- calendar_credentials : refresh_token OAuth Google milik tiap user
  (satu baris per email), dipakai backend untuk memanggil Calendar API
  atas nama user tanpa user harus login ulang.

Base memakai Base yang sama dengan model avatar, jadi tabel ini ikut
dibuat oleh create_all di main.py saat server start.
"""

from datetime import UTC, datetime

from sqlalchemy import DateTime, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.models.avatar import Base


# Waktu saat ini (UTC) untuk isian otomatis kolom tanggal.
def _now():
    return datetime.now(UTC)


class CalendarCredential(Base):
    __tablename__ = "calendar_credentials"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    # TODO keamanan: refresh_token masih disimpan apa adanya (teks polos).
    # Sebelum dipakai di produksi, enkripsi kolom ini (mis. Fernet dari
    # SECRET_KEY) supaya token tidak terbaca bila file DB bocor.
    refresh_token: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_now
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_now, onupdate=_now
    )
