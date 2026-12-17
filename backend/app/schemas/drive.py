"""Skema request/response untuk endpoint integrasi Google Drive."""

from pydantic import BaseModel


class DriveFile(BaseModel):
    id: str
    name: str
    mime_type: str
    modified_time: str  # ISO 8601 dari Google
    web_view_link: str | None = None


class FileListResponse(BaseModel):
    email: str
    files: list[DriveFile]
