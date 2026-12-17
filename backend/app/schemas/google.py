"""Skema bersama endpoint integrasi Google (Kalender, Drive, Gmail)."""

from pydantic import BaseModel


class AuthUrlResponse(BaseModel):
    url: str  # halaman persetujuan Google yang harus dibuka user


class StatusResponse(BaseModel):
    configured: bool  # kredensial OAuth Google sudah diisi di .env backend
    connected: bool  # email ini sudah punya refresh_token tersimpan
    email: str


class CallbackResponse(BaseModel):
    connected: bool
    email: str
    message: str
