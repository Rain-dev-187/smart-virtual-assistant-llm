"""Skema request/response untuk endpoint chat."""

from pydantic import BaseModel, Field

from app.schemas.rag import RagSumber
from app.schemas.search import SearchSource


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    session_id: str | None = None  # kosong = mulai sesi baru


class ChatResponse(BaseModel):
    reply: str
    # Mode penyusun jawaban: "stub"/"llm" untuk chat biasa, atau mode
    # pencarian web/RAG ("search-llm", "rag-llm", dst.) pada mode
    # otomatis yang terute ke web/dokumen.
    mode: str
    session_id: str
    # Rute mode otomatis yang dipakai backend: "chat", "web", atau
    # "dokumen". Frontend memakainya untuk label halus "dari pencarian
    # web" / "dari dokumen" di bawah jawaban.
    rute: str = "chat"
    # Sumber jawaban, hanya terisi pada rute web/dokumen; bentuknya
    # sama persis dengan respons endpoint chip manual masing-masing.
    sumber_web: list[SearchSource] = []
    sumber_dokumen: list[RagSumber] = []


class ChatMessage(BaseModel):
    role: str  # "user" atau "assistant"
    content: str
    ts: float


class HistoryResponse(BaseModel):
    session_id: str
    messages: list[ChatMessage]
