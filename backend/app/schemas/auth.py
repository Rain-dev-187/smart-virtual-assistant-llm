"""Skema request/response untuk endpoint autentikasi user (issue #23)."""

from datetime import datetime

from pydantic import BaseModel, Field, field_validator


class RegisterRequest(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=8, max_length=128)
    nama: str = Field(min_length=1, max_length=128)

    # Validasi format email sederhana: wajib mengandung "@" dan "." sesudahnya.
    @field_validator("email")
    @classmethod
    def _email_harus_valid(cls, value: str) -> str:
        email = value.strip().lower()
        _, _, domain = email.partition("@")
        if not domain or "." not in domain:
            raise ValueError("Format email tidak valid.")
        return email


class RegisterResponse(BaseModel):
    email: str
    nama: str
    is_verified: bool
    pesan: str
    # Hanya terisi di mode dev (API_KEY kosong) agar OTP bisa diuji tanpa
    # pengiriman email; di produksi selalu None. Lihat routes/auth.py.
    dev_otp: str | None = None


class VerifyOtpRequest(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    code: str = Field(min_length=6, max_length=6)
    purpose: str = "register"

    # Samakan normalisasi email dengan register (huruf kecil, tanpa spasi tepi).
    @field_validator("email")
    @classmethod
    def _normalisasi_email(cls, value: str) -> str:
        return value.strip().lower()


class VerifyOtpResponse(BaseModel):
    email: str
    purpose: str
    verified: bool


class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=1, max_length=128)

    # Samakan normalisasi email dengan register (huruf kecil, tanpa spasi tepi).
    @field_validator("email")
    @classmethod
    def _normalisasi_email(cls, value: str) -> str:
        return value.strip().lower()


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    # Status verifikasi email ikut dikirim; login tetap diizinkan sebelum
    # verifikasi, frontend yang memutuskan pembatasan fiturnya.
    is_verified: bool


class UserProfile(BaseModel):
    id: int
    email: str
    nama: str
    is_verified: bool
    created_at: datetime
