"""Model database untuk riwayat chat VITY.

Dua tabel:
- chat_sessions : satu baris per sesi percakapan (session_id jadi kunci)
- chat_messages : seluruh pesan tiap sesi, urut berdasarkan id

Base memakai Base yang sama dengan model avatar, jadi semua tabel
dibuat sekaligus oleh create_all di main.py saat server start.
"""

from datetime import UTC, datetime

from sqlalchemy import DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.models.avatar import Base


# Waktu saat ini (UTC) untuk isian otomatis kolom tanggal.
def _now():
    return datetime.now(UTC)


class ChatSession(Base):
    __tablename__ = "chat_sessions"

    session_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_now
    )


class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    session_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("chat_sessions.session_id"), index=True
    )
    role: Mapped[str] = mapped_column(String(16))  # "user" atau "assistant"
    content: Mapped[str] = mapped_column(Text)
    ts: Mapped[float] = mapped_column(Float)  # epoch detik, sama seperti store RAM
