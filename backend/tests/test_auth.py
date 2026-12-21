import os

# Pakai SQLite lokal untuk test (sebelum app diimpor & engine dibuat)
os.environ.setdefault("DATABASE_URL", "sqlite:///./test_avatar.db")

from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient
from sqlalchemy import select

from app.core.config import settings
from app.db import auth_store as store
from app.db.session import SessionLocal
from app.main import app
from app.models.user import OtpCode
from app.services import batas_login

client = TestClient(app)

EMAIL = "budi@example.com"
PASSWORD = "password-rahasia"
NAMA = "Budi Santoso"


# Persiapan tiap tes: kosongkan tabel user/OTP dan matikan API key (mode dev).
def setup_function():
    # tiap test mulai dari tabel auth kosong + mode dev (dev_otp aktif)
    store.reset_store()
    batas_login.reset_semua()
    settings.api_key = ""
    settings.smtp_host = ""


# Helper tes: daftarkan user contoh dan kembalikan respons register-nya.
def _register(email: str = EMAIL, password: str = PASSWORD, nama: str = NAMA):
    return client.post(
        "/api/auth/register",
        json={"email": email, "password": password, "nama": nama},
    )


# Helper tes: pilih kode 6 digit yang pasti berbeda dari kode OTP asli.
def _wrong_code(real_code: str) -> str:
    return "000000" if real_code != "000000" else "111111"


# Tes: alur penuh register -> verifikasi OTP -> login -> profil /auth/me.
def test_register_verify_login_me_flow():
    r = _register()
    assert r.status_code == 201
    body = r.json()
    assert body["email"] == EMAIL
    assert body["is_verified"] is False
    assert body["dev_otp"] and len(body["dev_otp"]) == 6  # mode dev

    r2 = client.post(
        "/api/auth/verify-otp", json={"email": EMAIL, "code": body["dev_otp"]}
    )
    assert r2.status_code == 200
    assert r2.json()["verified"] is True

    r3 = client.post(
        "/api/auth/login", json={"email": EMAIL, "password": PASSWORD}
    )
    assert r3.status_code == 200
    login_body = r3.json()
    assert login_body["is_verified"] is True
    token = login_body["access_token"]
    assert token

    r4 = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert r4.status_code == 200
    profile = r4.json()
    assert profile["email"] == EMAIL
    assert profile["nama"] == NAMA
    assert profile["is_verified"] is True


# Tes: register dengan email yang sama dua kali ditolak 409.
def test_register_duplicate_email_rejected():
    assert _register().status_code == 201
    r = _register()
    assert r.status_code == 409


# Tes: login dengan password salah ditolak 401.
def test_login_wrong_password_rejected():
    assert _register().status_code == 201
    r = client.post(
        "/api/auth/login", json={"email": EMAIL, "password": "password-salah-total"}
    )
    assert r.status_code == 401


# Tes: login dengan email yang belum terdaftar ditolak 401.
def test_login_unknown_email_rejected():
    r = client.post(
        "/api/auth/login", json={"email": "tidakada@example.com", "password": PASSWORD}
    )
    assert r.status_code == 401


# Tes: login tetap diizinkan sebelum verifikasi OTP, dengan is_verified False.
def test_login_before_verification_allowed_but_flagged():
    assert _register().status_code == 201
    r = client.post("/api/auth/login", json={"email": EMAIL, "password": PASSWORD})
    assert r.status_code == 200
    assert r.json()["is_verified"] is False


# Tes: kode OTP yang salah ditolak dan user tetap belum terverifikasi.
def test_verify_otp_wrong_code_rejected():
    body = _register().json()
    r = client.post(
        "/api/auth/verify-otp",
        json={"email": EMAIL, "code": _wrong_code(body["dev_otp"])},
    )
    assert r.status_code == 400
    user = store.find_user_by_email(EMAIL)
    assert user is not None and user.is_verified is False


# Tes: kode OTP yang sudah kedaluwarsa ditolak.
def test_verify_otp_expired_code_rejected():
    body = _register().json()

    # Mundurkan waktu kedaluwarsa OTP di database ke masa lalu.
    db = SessionLocal()
    try:
        row = db.scalars(select(OtpCode).where(OtpCode.email == EMAIL)).first()
        assert row is not None
        row.expires_at = datetime.now(UTC) - timedelta(minutes=1)
        db.commit()
    finally:
        db.close()

    r = client.post(
        "/api/auth/verify-otp", json={"email": EMAIL, "code": body["dev_otp"]}
    )
    assert r.status_code == 400


# Tes: kode OTP yang sudah dipakai tidak bisa dipakai kedua kali.
def test_verify_otp_cannot_be_reused():
    body = _register().json()
    payload = {"email": EMAIL, "code": body["dev_otp"]}
    assert client.post("/api/auth/verify-otp", json=payload).status_code == 200
    r = client.post("/api/auth/verify-otp", json=payload)
    assert r.status_code == 400


# Tes: /auth/me tanpa token ditolak 401.
def test_me_without_token_rejected():
    r = client.get("/api/auth/me")
    assert r.status_code == 401


# Tes: /auth/me dengan token asal-asalan ditolak 401.
def test_me_with_garbage_token_rejected():
    r = client.get(
        "/api/auth/me", headers={"Authorization": "Bearer token.ngasal.banget"}
    )
    assert r.status_code == 401
