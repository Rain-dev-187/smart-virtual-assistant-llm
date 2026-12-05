from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import auth, avatar, chat, health, share
from app.db.session import engine

# Diimpor supaya tabel chat ikut terdaftar di Base yang sama dengan avatar.
from app.models import chat as _chat_models  # noqa: F401

# Diimpor supaya tabel users & otp_codes (auth) ikut terdaftar di Base yang sama.
from app.models import user as _user_models  # noqa: F401
from app.models.avatar import Base as AvatarBase

app = FastAPI(title="VITY API")

# Tabel avatar, chat, dan auth dibuat otomatis saat startup (satu Base yang sama).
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


# Endpoint akar: penanda service VITY berjalan.
@app.get("/")
def root():
    return {"status": "ok", "service": "vity"}
