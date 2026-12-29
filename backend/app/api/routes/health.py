import uuid

from fastapi import APIRouter

router = APIRouter()

# Identitas proses backend ini. Nilainya dibuat sekali saat backend
# menyala dan berubah setiap backend dimatikan lalu dinyalakan lagi,
# sehingga frontend tahu sesi login harus dihapus.
ID_PROSES = uuid.uuid4().hex


# Cek kesehatan: penanda backend hidup dan siap menerima request,
# beserta identitas prosesnya untuk penjaga sesi di frontend.
@router.get("/health")
def health():
    return {"status": "ok", "boot_id": ID_PROSES}
