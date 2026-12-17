"""Skema request/response untuk endpoint integrasi Gmail."""

from pydantic import BaseModel


class GmailMessage(BaseModel):
    id: str
    sender: str
    subject: str
    snippet: str
    date: str  # ISO 8601 (atau header Date mentah bila epoch tidak terbaca)


class MessageListResponse(BaseModel):
    email: str
    messages: list[GmailMessage]
