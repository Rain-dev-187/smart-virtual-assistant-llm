"""Skema request/response untuk endpoint pencarian web (Tavily)."""

from pydantic import BaseModel, Field, field_validator


class SearchQueryRequest(BaseModel):
    # Pertanyaan dibatasi 500 karakter: cukup untuk kata kunci web,
    # dan mencegah prompt/kuota membengkak dari tempelan teks raksasa.
    question: str = Field(min_length=1, max_length=500)
    # Klien boleh meminta berapa pun; server memotongnya ke maks 5
    # (lihat MAKS_HASIL di services/search.py).
    max_results: int = Field(default=5, ge=1)

    # Memotong spasi tepi dan menolak pertanyaan yang isinya cuma spasi.
    @field_validator("question")
    @classmethod
    def _pertanyaan_tidak_kosong(cls, nilai: str) -> str:
        bersih = nilai.strip()
        if not bersih:
            raise ValueError("Pertanyaan tidak boleh kosong.")
        return bersih


class SearchSource(BaseModel):
    title: str
    url: str
    content: str
    score: float


class SearchQueryResponse(BaseModel):
    answer: str
    sources: list[SearchSource]
    # "search-llm", "search-context", "search-no-results",
    # atau "search-not-active" (SEARCH_API_KEY belum diisi).
    mode: str
