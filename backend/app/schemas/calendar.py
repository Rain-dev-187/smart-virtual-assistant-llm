"""Skema request/response untuk endpoint integrasi Google Calendar."""

from pydantic import BaseModel, Field

# Skema bersama semua layanan Google; diimpor ulang di sini supaya
# import lama dari app.schemas.calendar tetap bekerja.
from app.schemas.google import (  # noqa: F401
    AuthUrlResponse,
    CallbackResponse,
    StatusResponse,
)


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
