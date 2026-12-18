from fastapi import APIRouter, Depends

from app.api.deps import require_api_key
from app.db import chat_store as store
from app.schemas.chat import ChatMessage, ChatRequest, ChatResponse, HistoryResponse
from app.services.chat_otomatis import jawab_chat_otomatis

router = APIRouter()


@router.post("/chat", response_model=ChatResponse)
def chat(req: ChatRequest, _auth: None = Depends(require_api_key)):
    """Kirim pesan mode otomatis. Kirim session_id untuk lanjutkan sesi.

    Backend memutuskan rute pertanyaan (chat biasa, pencarian web, atau
    dokumen RAG) — pengguna tidak wajib menyalakan chip dulu. Chip
    manual di frontend tetap memanggil endpoint web/RAG langsung.
    """
    session_id = store.get_or_create_session(req.session_id)
    store.add_message(session_id, "user", req.message)

    history = [
        {"role": m.role, "content": m.content} for m in store.get_history(session_id)
    ]
    hasil = jawab_chat_otomatis(
        req.message, history=history[:-1]
    )  # tanpa pesan barusan
    store.add_message(session_id, "assistant", hasil["reply"])

    return ChatResponse(
        reply=hasil["reply"],
        mode=hasil["mode"],
        session_id=session_id,
        rute=hasil["rute"],
        sumber_web=hasil["sumber_web"],
        sumber_dokumen=hasil["sumber_dokumen"],
    )


@router.get("/chat/history/{session_id}", response_model=HistoryResponse)
def history(session_id: str, _auth: None = Depends(require_api_key)):
    """Ambil seluruh riwayat percakapan satu sesi."""
    messages = [
        ChatMessage(role=m.role, content=m.content, ts=m.ts)
        for m in store.get_history(session_id)
    ]
    return HistoryResponse(session_id=session_id, messages=messages)


@router.delete("/chat/history/{session_id}")
def delete_history(session_id: str, _auth: None = Depends(require_api_key)):
    """Hapus riwayat satu sesi."""
    found = store.clear_history(session_id)
    return {"session_id": session_id, "deleted": found}
