from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import (
    auth,
    avatar,
    calendar,
    chat,
    drive,
    gmail,
    health,
    rag,
    search,
    share,
)
from app.db.session import engine

# Diimpor supaya tabel chat, kalender, kredensial Google, dan auth ikut terdaftar di Base yang sama dengan avatar.
from app.models import calendar as _calendar_models  # noqa: F401
from app.models import chat as _chat_models  # noqa: F401
from app.models import google_credential as _google_models  # noqa: F401
from app.models import user as _user_models  # noqa: F401
from app.models.avatar import Base as AvatarBase

app = FastAPI(title="VITY API")

# Tabel avatar, chat, kalender, dan auth dibuat otomatis saat startup (satu Base yang sama).
AvatarBase.metadata.create_all(bind=engine)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router, prefix="/api")
app.include_router(auth.router, prefix="/api")
app.include_router(chat.router, prefix="/api")
app.include_router(avatar.router, prefix="/api")
app.include_router(share.router, prefix="/api")
app.include_router(calendar.router, prefix="/api")
app.include_router(drive.router, prefix="/api")
app.include_router(gmail.router, prefix="/api")
app.include_router(rag.router, prefix="/api")
app.include_router(search.router, prefix="/api")


# Endpoint akar: penanda service VITY berjalan.
@app.get("/")
def root():
    return {"status": "ok", "service": "vity"}
