import os

# Pakai SQLite lokal untuk test (sebelum app diimpor & engine dibuat)
os.environ.setdefault("DATABASE_URL", "sqlite:///./test_avatar.db")

from sqlalchemy import select

from app.db import chat_store as store
from app.db.session import SessionLocal
from app.main import app  # noqa: F401 — diimpor agar tabel dibuat saat startup
from app.models.chat import ChatMessage as ChatMessageRow


# Persiapan tiap tes: kosongkan tabel chat supaya tiap tes mulai bersih.
def setup_function():
    store.reset_store()


# Tes: pesan yang disimpan bisa diambil kembali dengan urutan dan isi yang sama.
def test_store_simpan_dan_ambil_riwayat():
    session_id = store.get_or_create_session(None)
    store.add_message(session_id, "user", "halo")
    store.add_message(session_id, "assistant", "halo juga")

    history = store.get_history(session_id)
    assert [m.role for m in history] == ["user", "assistant"]
    assert [m.content for m in history] == ["halo", "halo juga"]
    assert all(m.ts > 0 for m in history)


# Tes: pesan benar-benar tersimpan sebagai baris di tabel database, bukan di RAM.
def test_store_pesan_tersimpan_di_database():
    session_id = store.get_or_create_session(None)
    store.add_message(session_id, "user", "cek database")

    db = SessionLocal()
    try:
        rows = db.scalars(
            select(ChatMessageRow).where(ChatMessageRow.session_id == session_id)
        ).all()
    finally:
        db.close()
    assert len(rows) == 1
    assert rows[0].content == "cek database"


# Tes: session_id yang dikenal dikembalikan apa adanya, yang asing diganti baru.
def test_store_sesi_dikenal_dan_tidak_dikenal():
    session_id = store.get_or_create_session(None)
    assert store.get_or_create_session(session_id) == session_id

    baru = store.get_or_create_session("id-yang-tidak-ada")
    assert baru != "id-yang-tidak-ada"
    assert store.get_history(baru) == []


# Tes: riwayat sesi yang ditambah lewat add_message langsung ikut terdaftar.
def test_store_add_message_membuat_sesi():
    store.add_message("sesi-manual", "user", "langsung catat")
    assert store.get_or_create_session("sesi-manual") == "sesi-manual"
    assert len(store.get_history("sesi-manual")) == 1


# Tes: clear_history menghapus pesan dan melaporkan status keberadaan sesi.
def test_store_hapus_riwayat():
    session_id = store.get_or_create_session(None)
    store.add_message(session_id, "user", "halo")

    assert store.clear_history(session_id) is True
    assert store.get_history(session_id) == []
    # Sesi yang sudah tidak ada dilaporkan False.
    assert store.clear_history(session_id) is False
