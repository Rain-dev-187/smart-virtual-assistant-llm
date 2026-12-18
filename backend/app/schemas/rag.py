"""Skema request/response untuk endpoint RAG."""

from pydantic import BaseModel, Field


class RagQueryRequest(BaseModel):
    pertanyaan: str = Field(min_length=1, max_length=4000)
    top_k: int = Field(default=3, ge=1, le=10)


class RagSumber(BaseModel):
    sumber: str
    skor: float
    teks: str


class RagQueryResponse(BaseModel):
    jawaban: str
    mode: str  # "rag-llm", "rag-konteks", atau "rag-tanpa-konteks"
    mode_pencarian: str
    sumber: list[RagSumber]


class RagStatusResponse(BaseModel):
    dokumen: list[str]
    jumlah_dokumen: int
    jumlah_potongan: int
    mode_pencarian: str
    folder_dokumen: str
    # Nama unggahan terakhir (persisten di folder dokumen), atau None
    # bila belum ada unggahan yang tercatat.
    dokumen_terakhir: str | None = None
