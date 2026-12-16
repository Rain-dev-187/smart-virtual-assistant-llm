"""Endpoint pencarian web: tanya ke web lewat Tavily (issue #38).

POST /api/search/query menjawab pertanyaan berdasarkan hasil
pencarian web, lengkap dengan sumbernya. Kunci Tavily dibaca backend
dari SEARCH_API_KEY di .env — frontend tidak pernah melihatnya.
Endpoint dijaga X-API-Key yang sama dengan endpoint lain (kosong
di .env = mode dev), sama seperti endpoint RAG.
"""

from fastapi import APIRouter, Depends, HTTPException

from app.api.deps import require_api_key
from app.schemas.search import SearchQueryRequest, SearchQueryResponse
from app.services.search import SearchError, jawab_pencarian

router = APIRouter()


# Menjawab pertanyaan dari hasil pencarian web beserta sumbernya.
# SEARCH_API_KEY kosong bukan error: respons 200 mode
# "search-not-active" supaya frontend bisa menampilkan petunjuk
# pengaktifan. Kegagalan Tavily menjadi 502 dengan pesan bersih.
@router.post("/search/query", response_model=SearchQueryResponse)
def tanya_web(payload: SearchQueryRequest, _auth: None = Depends(require_api_key)):
    try:
        return jawab_pencarian(payload.question, maks_hasil=payload.max_results)
    except SearchError as e:
        raise HTTPException(status_code=502, detail=str(e))
