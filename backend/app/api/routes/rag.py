"""Endpoint RAG: tanya isi dokumen, unggah dokumen, dan status indeks.

Dokumen bawaan dibaca dari folder rag/dokumen di akar repo (atau
RAG_DOCS_DIR di .env). Pengguna bisa mengunggah .txt/.md/.pdf/.docx baru
lewat POST /api/rag/upload, lalu langsung menanyakan isinya lewat
POST /api/rag/query. Semua endpoint dijaga X-API-Key yang sama
dengan endpoint lain (kosong di .env = mode dev).
"""

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile

from app.api.deps import require_api_key
from app.schemas.rag import RagQueryRequest, RagQueryResponse, RagStatusResponse
from app.services.rag import layanan_rag

router = APIRouter()

BATAS_BYTE = 20 * 1024 * 1024  # 20 MB, sama dengan endpoint share


# Status indeks RAG: dokumen apa saja yang termuat dan mode pencariannya.
@router.get("/rag/status", response_model=RagStatusResponse)
def status_rag(_auth: None = Depends(require_api_key)):
    if layanan_rag.indeks is None:
        layanan_rag.muat_ulang()
    return layanan_rag.status()


# Menjawab pertanyaan berdasarkan dokumen yang termuat, lengkap dengan
# potongan konteks dan nama sumbernya.
@router.post("/rag/query", response_model=RagQueryResponse)
def tanya_rag(payload: RagQueryRequest, _auth: None = Depends(require_api_key)):
    return layanan_rag.jawab(payload.pertanyaan, top_k=payload.top_k)


# Mengunggah satu dokumen .txt/.md/.pdf/.docx ke folder dokumen dan
# mengindeks ulang, supaya isinya langsung bisa ditanyakan.
@router.post("/rag/upload", response_model=RagStatusResponse)
async def unggah_dokumen(
    file: UploadFile = File(...), _auth: None = Depends(require_api_key)
):
    # Baca paling banyak batas+1 byte agar berkas raksasa tidak
    # sempat memenuhi memori sebelum ditolak.
    data = await file.read(BATAS_BYTE + 1)
    if len(data) > BATAS_BYTE:
        raise HTTPException(status_code=413, detail="File terlalu besar (maks 20 MB).")
    try:
        return layanan_rag.simpan_dokumen(file.filename or "dokumen.txt", data)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
