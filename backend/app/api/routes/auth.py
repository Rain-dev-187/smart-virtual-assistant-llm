"""Endpoint autentikasi user: register, verifikasi OTP, login, profil.

Alur register: user mendaftar -> server membuat kode OTP 6 digit dan
menyimpan HASH-nya saja -> user memanggil /auth/verify-otp dengan kode
itu -> akun menjadi terverifikasi. Bila SMTP diatur di .env, kode
dikirim ke email pengguna. Bila belum, mode demo mengembalikan kode
lewat field dev_otp supaya alur tetap bisa diuji.
"""

from fastapi import APIRouter, Depends, HTTPException, Request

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
from app.services import batas_login, email_otp

router = APIRouter()


# Mengambil alamat IP pemanggil untuk kunci batas percobaan.
def _ip_pemanggil(request: Request) -> str:
    return request.client.host if request.client else "tidak-diketahui"


# Membuat kode OTP baru, menyimpannya, dan mengirimnya bila SMTP aktif.
def _buat_dan_kirim_otp(email: str) -> tuple[str, bool]:
    code = auth_service.generate_otp_code()
    auth_store.save_otp(
        email=email,
        code_hash=auth_service.hash_otp_code(
            email, code, auth_service.OTP_PURPOSE_REGISTER
        ),
        purpose=auth_service.OTP_PURPOSE_REGISTER,
        expires_at=auth_service.otp_expires_at(),
    )
    terkirim = False
    if email_otp.smtp_aktif():
        try:
            terkirim = email_otp.kirim_otp_email(email, code)
        except Exception:
            terkirim = False
    return code, terkirim


@router.post("/auth/register", response_model=RegisterResponse, status_code=201)
def register(req: RegisterRequest, request: Request):
    """Daftarkan user baru dan buat kode OTP verifikasi untuk email-nya."""
    if auth_store.find_user_by_email(req.email) is not None:
        raise HTTPException(status_code=409, detail="Email sudah terdaftar.")
    for kunci in (req.email, _ip_pemanggil(request)):
        sisa = batas_login.sisa_kunci_minta_kode(kunci)
        if sisa:
            raise HTTPException(
                status_code=429,
                detail=f"Terlalu sering meminta kode. Coba lagi dalam {sisa} detik.",
            )

    user = auth_store.create_user(
        email=req.email,
        nama=req.nama,
        password_hash=auth_service.hash_password(req.password),
    )

    batas_login.catat_minta_kode(req.email)
    batas_login.catat_minta_kode(_ip_pemanggil(request))
    code, terkirim = _buat_dan_kirim_otp(req.email)

    # Bila email terkirim, kode tidak ditampilkan. Bila SMTP belum
    # diatur, mode demo mengembalikan dev_otp agar alur bisa diuji.
    dev_otp = None if terkirim else (code if not settings.api_key else None)
    pesan = (
        "Registrasi berhasil. Kode OTP sudah dikirim ke email kamu (berlaku 10 menit)."
        if terkirim
        else "Registrasi berhasil. Verifikasi email dengan kode OTP (berlaku 10 menit)."
    )
    return RegisterResponse(
        email=user.email,
        nama=user.nama,
        is_verified=user.is_verified,
        pesan=pesan,
        dev_otp=dev_otp,
    )


@router.post("/auth/resend-otp", response_model=RegisterResponse)
def resend_otp(req: VerifyOtpRequest, request: Request):
    """Kirim ulang kode OTP untuk email yang sudah terdaftar."""
    user = auth_store.find_user_by_email(req.email)
    if user is None:
        raise HTTPException(status_code=404, detail="Email belum terdaftar.")
    for kunci in (req.email, _ip_pemanggil(request)):
        sisa = batas_login.sisa_kunci_minta_kode(kunci)
        if sisa:
            raise HTTPException(
                status_code=429,
                detail=f"Terlalu sering meminta kode. Coba lagi dalam {sisa} detik.",
            )
    batas_login.catat_minta_kode(req.email)
    batas_login.catat_minta_kode(_ip_pemanggil(request))
    code, terkirim = _buat_dan_kirim_otp(req.email)
    dev_otp = None if terkirim else (code if not settings.api_key else None)
    return RegisterResponse(
        email=user.email,
        nama=user.nama,
        is_verified=user.is_verified,
        pesan="Kode OTP baru sudah dikirim ke email kamu."
        if terkirim
        else "Kode OTP baru dibuat (mode demo).",
        dev_otp=dev_otp,
    )


@router.post("/auth/verify-otp", response_model=VerifyOtpResponse)
def verify_otp(req: VerifyOtpRequest, request: Request):
    """Periksa kode OTP: harus cocok, belum kedaluwarsa, dan belum terpakai."""
    for kunci in (req.email, _ip_pemanggil(request)):
        sisa = batas_login.sisa_kunci_otp(kunci)
        if sisa:
            raise HTTPException(
                status_code=429,
                detail=f"Terlalu banyak kode salah. Coba lagi dalam {sisa} detik.",
            )
    record = auth_store.find_active_otp(req.email, req.purpose)
    if record is None:
        raise HTTPException(
            status_code=400, detail="Tidak ada kode OTP aktif untuk email ini."
        )
    if auth_service.is_expired(record.expires_at):
        raise HTTPException(status_code=400, detail="Kode OTP sudah kedaluwarsa.")
    expected = auth_service.hash_otp_code(req.email, req.code, req.purpose)
    if expected != record.code_hash:
        batas_login.catat_otp_salah(req.email)
        batas_login.catat_otp_salah(_ip_pemanggil(request))
        raise HTTPException(status_code=400, detail="Kode OTP salah.")

    batas_login.reset_otp_salah(req.email)
    batas_login.reset_otp_salah(_ip_pemanggil(request))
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
