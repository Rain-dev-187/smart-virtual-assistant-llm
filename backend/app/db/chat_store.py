"""Penyimpanan riwayat chat berbasis database (pengganti store RAM).

Catatan untuk tim:
- Memakai SQLAlchemy lewat engine di app.db.session, jadi databasenya
  mengikuti DATABASE_URL di .env: PostgreSQL untuk produksi, SQLite
  untuk demo lokal tanpa Docker.
- Interface fungsi di file ini sama persis dengan app.db.memory dulu,
  jadi route chat tidak berubah selain sumber impornya.
- Riwayat sekarang persisten: restart server tidak lagi menghapus
  percakapan, selama file/DB yang sama dipakai.
"""

from __future__ import annotations

import time
import uuid
from dataclasses import dataclass, field

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.db.session import SessionLocal
from app.models.chat import ChatMessage as ChatMessageRow
from app.models.chat import ChatSession


@dataclass
class Message:
    role: str  # "user" atau "assistant"
    content: str
    ts: float = field(default_factory=time.time)


# Mengambil baris sesi dari database; None bila session_id belum terdaftar.
def _find_session(db: Session, session_id: str) -> ChatSession | None:
    return db.get(ChatSession, session_id)


# Memastikan baris sesi ada, dibuat bila belum (pasangan setdefault di store RAM).
def _ensure_session(db: Session, session_id: str) -> None:
    if _find_session(db, session_id) is None:
        db.add(ChatSession(session_id=session_id))
        db.flush()


def get_or_create_session(session_id: str | None) -> str:
    """Kembalikan session_id yang dipakai. Buat baru kalau kosong/tidak dikenal."""
    db = SessionLocal()
    try:
        if session_id and _find_session(db, session_id) is not None:
            return session_id
        new_id = uuid.uuid4().hex[:12]
        db.add(ChatSession(session_id=new_id))
        db.commit()
        return new_id
    finally:
        db.close()


# Menambahkan satu pesan (user/assistant) ke riwayat sesi.
def add_message(session_id: str, role: str, content: str) -> None:
    db = SessionLocal()
    try:
        _ensure_session(db, session_id)
        db.add(
            ChatMessageRow(
                session_id=session_id, role=role, content=content, ts=time.time()
            )
        )
        db.commit()
    finally:
        db.close()


# Mengambil salinan riwayat pesan satu sesi (daftar kosong bila tidak ada).
def get_history(session_id: str) -> list[Message]:
    db = SessionLocal()
    try:
        rows = db.scalars(
            select(ChatMessageRow)
            .where(ChatMessageRow.session_id == session_id)
            .order_by(ChatMessageRow.id)
        ).all()
        return [Message(role=r.role, content=r.content, ts=r.ts) for r in rows]
    finally:
        db.close()


def clear_history(session_id: str) -> bool:
    """Hapus riwayat satu sesi. Kembalikan True kalau sesi itu ada."""
    db = SessionLocal()
    try:
        if _find_session(db, session_id) is None:
            return False
        db.execute(
            delete(ChatMessageRow).where(ChatMessageRow.session_id == session_id)
        )
        db.execute(delete(ChatSession).where(ChatSession.session_id == session_id))
        db.commit()
        return True
    finally:
        db.close()


def reset_store() -> None:
    """Kosongkan semua sesi. Dipakai oleh test supaya tiap test mulai bersih."""
    db = SessionLocal()
    try:
        db.execute(delete(ChatMessageRow))
        db.execute(delete(ChatSession))
        db.commit()
    finally:
        db.close()
