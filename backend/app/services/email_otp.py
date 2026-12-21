"""Pengiriman kode OTP lewat email memakai SMTP pustaka standar.

Pengaturan dibaca dari .env: SMTP_HOST, SMTP_PORT, SMTP_USER,
SMTP_PASSWORD, dan SMTP_FROM. Bila host atau pengirim belum diatur,
layanan dianggap belum aktif dan alur lama mode demo (dev_otp) tetap
berjalan dengan status yang jujur.
"""

import smtplib
import ssl
from email.message import EmailMessage

from app.core.config import settings


# Memeriksa apakah SMTP sudah diatur cukup untuk mengirim email.
def smtp_aktif() -> bool:
    return bool(settings.smtp_host and (settings.smtp_from or settings.smtp_user))


# Menyusun pesan email berisi kode OTP untuk pengguna.
def susun_pesan_otp(email_tujuan: str, kode: str) -> EmailMessage:
    pesan = EmailMessage()
    pesan["Subject"] = "Kode verifikasi VITY"
    pesan["From"] = settings.smtp_from or settings.smtp_user
    pesan["To"] = email_tujuan
    pesan.set_content(
        "Halo,\n\n"
        f"Kode verifikasi VITY kamu adalah: {kode}\n"
        "Kode ini berlaku 10 menit. Jangan berikan kode ini kepada siapa pun.\n\n"
        "Kalau kamu tidak meminta kode ini, abaikan email ini.\n\n"
        "VITY — Cepet Lancar Dan Plong"
    )
    return pesan


# Mengirim kode OTP ke email pengguna; True bila terkirim.
def kirim_otp_email(email_tujuan: str, kode: str) -> bool:
    if not smtp_aktif():
        return False
    pesan = susun_pesan_otp(email_tujuan, kode)
    konteks = ssl.create_default_context()
    if settings.smtp_port == 465:
        with smtplib.SMTP_SSL(
            settings.smtp_host, settings.smtp_port, context=konteks, timeout=20
        ) as server:
            if settings.smtp_user:
                server.login(settings.smtp_user, settings.smtp_password)
            server.send_message(pesan)
    else:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=20) as server:
            server.starttls(context=konteks)
            if settings.smtp_user:
                server.login(settings.smtp_user, settings.smtp_password)
            server.send_message(pesan)
    return True
