"""Endpoint autentikasi user: register, verifikasi OTP, login, profil.

Alur register: user mendaftar -> server membuat kode OTP 6 digit dan
menyimpan HASH-nya saja -> user memanggil /auth/verify-otp dengan kode
itu -> akun menjadi terverifikasi. Pengiriman kode lewat email (SMTP)
belum tersedia; selama masa pengembangan, kode hanya bisa didapat dari
field dev_otp pada respons register di mode dev (API_KEY kosong).
"""

from fastapi import APIRouter, Depends, HTTPException

from app.api.deps import get_current_user
from app.core.config import settings
from app.db import auth_store
from app.schemas.auth import (
    LoginRequest,
    LoginResponse,
    RegisterRequest,
    RegisterResponse,
    UserProfile,
    VerifyOtpRequest,
    VerifyOtpResponse,
)
from app.services import auth as auth_service

router = APIRouter()


@router.post("/auth/register", response_model=RegisterResponse, status_code=201)
def register(req: RegisterRequest):
    """Daftarkan user baru dan buat kode OTP verifikasi untuk email-nya."""
    if auth_store.find_user_by_email(req.email) is not None:
        raise HTTPException(status_code=409, detail="Email sudah terdaftar.")

    user = auth_store.create_user(
        email=req.email,
        nama=req.nama,
        password_hash=auth_service.hash_password(req.password),
    )

    code = auth_service.generate_otp_code()
    auth_store.save_otp(
        email=req.email,
        code_hash=auth_service.hash_otp_code(
            req.email, code, auth_service.OTP_PURPOSE_REGISTER
        ),
        purpose=auth_service.OTP_PURPOSE_REGISTER,
        expires_at=auth_service.otp_expires_at(),
    )

    # Mode dev (API_KEY kosong, pola yang sama seperti require_api_key):
    # kode OTP ikut dikembalikan agar bisa diuji tanpa SMTP. Di produksi
    # field ini selalu None dan kode hanya dikirim lewat email.
    dev_otp = code if not settings.api_key else None
    return RegisterResponse(
        email=user.email,
        nama=user.nama,
        is_verified=user.is_verified,
        pesan="Registrasi berhasil. Verifikasi email dengan kode OTP (berlaku 10 menit).",
        dev_otp=dev_otp,
    )


@router.post("/auth/verify-otp", response_model=VerifyOtpResponse)
def verify_otp(req: VerifyOtpRequest):
    """Periksa kode OTP: harus cocok, belum kedaluwarsa, dan belum terpakai."""
    record = auth_store.find_active_otp(req.email, req.purpose)
    if record is None:
        raise HTTPException(
            status_code=400, detail="Tidak ada kode OTP aktif untuk email ini."
        )
    if auth_service.is_expired(record.expires_at):
        raise HTTPException(status_code=400, detail="Kode OTP sudah kedaluwarsa.")
    expected = auth_service.hash_otp_code(req.email, req.code, req.purpose)
    if expected != record.code_hash:
        raise HTTPException(status_code=400, detail="Kode OTP salah.")

    auth_store.mark_otp_used(record.id)
    if req.purpose == auth_service.OTP_PURPOSE_REGISTER:
        auth_store.mark_user_verified(req.email)
    return VerifyOtpResponse(email=req.email, purpose=req.purpose, verified=True)


@router.post("/auth/login", response_model=LoginResponse)
def login(req: LoginRequest):
    """Periksa email+password dan kembalikan token JWT (berlaku 24 jam)."""
    user = auth_store.find_user_by_email(req.email)
    if user is None or not auth_service.verify_password(
        req.password, user.password_hash
    ):
        raise HTTPException(status_code=401, detail="Email atau password salah.")

    token = auth_service.create_access_token(user.id, user.email)
    return LoginResponse(access_token=token, is_verified=user.is_verified)


@router.get("/auth/me", response_model=UserProfile)
def me(current_user: auth_store.UserRecord = Depends(get_current_user)):
    """Kembalikan profil user pemilik token JWT di header Authorization."""
    return UserProfile(
        id=current_user.id,
        email=current_user.email,
        nama=current_user.nama,
        is_verified=current_user.is_verified,
        created_at=current_user.created_at,
    )
