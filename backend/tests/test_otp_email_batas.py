"""Tes OTP email SMTP (dimock) dan batas percobaan login."""

import os

# Pakai SQLite lokal untuk tes sebelum aplikasi diimpor.
os.environ.setdefault("DATABASE_URL", "sqlite:///./test-vity.db")

from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient

from app.core.config import settings
from app.db import auth_store as store
from app.main import app
from app.services import batas_login

client = TestClient(app)
EMAIL = "sari@example.com"
PASSWORD = "rahasia123"


# Persiapan tiap tes: kosongkan auth, batas, dan pengaturan SMTP.
def setup_function():
    store.reset_store()
    batas_login.reset_semua()
    settings.api_key = ""
    settings.smtp_host = ""
    settings.smtp_user = ""
    settings.smtp_password = ""
    settings.smtp_from = ""


# Helper tes: daftarkan pengguna contoh.
def _register(email: str = EMAIL):
    return client.post(
        "/api/auth/register",
        json={"email": email, "password": PASSWORD, "nama": "Sari"},
    )


# Tes: tanpa SMTP, mode demo tetap mengembalikan dev_otp.
def test_tanpa_smtp_mode_demo():
    r = _register()
    assert r.status_code == 201
    assert r.json()["dev_otp"]


# Tes: dengan SMTP dimock, email terkirim dan dev_otp disembunyikan.
def test_smtp_terkirim_dev_otp_sembunyi():
    settings.smtp_host = "smtp.example.com"
    settings.smtp_port = 587
    settings.smtp_user = "pengirim@example.com"
    settings.smtp_password = "kata-sandi-aplikasi"
    settings.smtp_from = "pengirim@example.com"
    server = MagicMock()
    with patch("app.services.email_otp.smtplib.SMTP") as smtp_cls:
        smtp_cls.return_value.__enter__.return_value = server
        r = _register()
    assert r.status_code == 201
    assert r.json()["dev_otp"] is None
    assert "dikirim ke email" in r.json()["pesan"]
    server.starttls.assert_called_once()
    server.login.assert_called_once()
    pesan = server.send_message.call_args[0][0]
    assert pesan["To"] == EMAIL
    assert "Kode verifikasi VITY" in pesan["Subject"]


# Tes: lima OTP salah mengunci percobaan berikutnya dengan 429.
def test_batas_otp_salah():
    kode = _register().json()["dev_otp"]
    salah = "000000" if kode != "000000" else "111111"
    for _ in range(5):
        r = client.post(
            "/api/auth/verify-otp", json={"email": EMAIL, "code": salah}
        )
        assert r.status_code == 400
    r = client.post("/api/auth/verify-otp", json={"email": EMAIL, "code": kode})
    assert r.status_code == 429
    assert "Terlalu banyak kode salah" in r.json()["detail"]


# Tes: permintaan kode ulang dibatasi tiga kali per jendela.
def test_batas_minta_kode():
    assert _register().status_code == 201
    for _ in range(2):
        r = client.post(
            "/api/auth/resend-otp", json={"email": EMAIL, "code": "123456"}
        )
        assert r.status_code == 200
    r = client.post("/api/auth/resend-otp", json={"email": EMAIL, "code": "123456"})
    assert r.status_code == 429
    assert "Terlalu sering meminta kode" in r.json()["detail"]


# Tes: endpoint hapus riwayat chat menghapus sesi.
def test_hapus_riwayat_chat():
    from app.db import chat_store

    chat_store.reset_store()
    sesi = chat_store.get_or_create_session(None)
    chat_store.add_message(sesi, "user", "halo")
    r = client.delete(f"/api/chat/history/{sesi}")
    assert r.status_code == 200
    assert r.json()["deleted"] is True
    assert chat_store.get_history(sesi) == []
