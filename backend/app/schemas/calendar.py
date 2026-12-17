"""Skema request/response untuk endpoint integrasi Google Calendar."""

from pydantic import BaseModel, Field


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


class CalendarEvent(BaseModel):
    id: str
    summary: str
    start: str  # ISO 8601 (atau tanggal saja untuk event seharian)
    end: str
    html_link: str | None = None


class EventListResponse(BaseModel):
    email: str
    events: list[CalendarEvent]


class CreateEventRequest(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    summary: str = Field(min_length=1, max_length=200)
    start: str  # ISO 8601, mis. 2026-12-10T09:00:00+07:00
    end: str  # ISO 8601, harus setelah start


class CreateEventResponse(BaseModel):
    id: str  # id event di Google Calendar
    summary: str
    start: str
    end: str
    html_link: str | None = None
