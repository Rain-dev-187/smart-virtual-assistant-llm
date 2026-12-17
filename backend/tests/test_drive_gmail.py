import os
from urllib.parse import parse_qs, urlparse

# Pakai SQLite lokal untuk test (sebelum app diimpor & engine dibuat)
os.environ.setdefault("DATABASE_URL", "sqlite:///./test-vity.db")

from fastapi.testclient import TestClient

from app.core.config import settings
from app.db import google_store as store
from app.main import app
from app.services import drive_google, gmail_google

client = TestClient(app)

EMAIL = "user@mail.com"


# Request palsu ala googleapiclient: execute() mengembalikan hasil tetap.
class FakeRequest:
    # Menyimpan hasil yang akan dikembalikan execute().
    def __init__(self, hasil):
        self._hasil = hasil

    # Meniru .execute() pada request googleapiclient.
    def execute(self):
        return self._hasil


# Service Drive palsu: meniru files().list() tanpa jaringan.
class FakeDriveService:
    # files: daftar berkas mentah ala Google yang dikembalikan list().
    def __init__(self, files=None):
        self._files = files or []

    # Meniru service.files() yang mengembalikan resource itu sendiri.
    def files(self):
        return self

    # Meniru files().list(): selalu mengembalikan files yang disiapkan test.
    def list(self, **kwargs):
        return FakeRequest({"files": self._files})


# Service Gmail palsu: meniru users().messages().list()/get() tanpa jaringan.
class FakeGmailService:
    # pesan: dict id -> pesan mentah ala Google untuk get().
    def __init__(self, pesan=None):
        self._pesan = pesan or {}

    # Meniru service.users() yang mengembalikan resource itu sendiri.
    def users(self):
        return self

    # Meniru users().messages() yang mengembalikan resource itu sendiri.
    def messages(self):
        return self

    # Meniru messages().list(): id semua pesan yang disiapkan test.
    def list(self, **kwargs):
        return FakeRequest(
            {"messages": [{"id": pid} for pid in self._pesan]}
        )

    # Meniru messages().get(): pesan mentah sesuai id yang diminta.
    def get(self, userId=None, id=None, **kwargs):
        return FakeRequest(self._pesan[id])


# Persiapan tiap tes: kosongkan kredensial, matikan auth, kosongkan kredensial Google.
def setup_function():
    store.reset_store()
    settings.api_key = ""
    settings.google_client_id = ""
    settings.google_client_secret = ""


# Mengisi kredensial OAuth dummy supaya integrasi dianggap sudah diatur.
def _atur_kredensial_dummy():
    settings.google_client_id = "client-dummy"
    settings.google_client_secret = "secret-dummy"


# Tes: status Drive/Gmail jujur saat OAuth belum diatur di .env.
def test_status_belum_diatur():
    for layanan in ("drive", "gmail"):
        r = client.get(f"/api/{layanan}/status", params={"email": EMAIL})
        assert r.status_code == 200
        assert r.json() == {"configured": False, "connected": False, "email": EMAIL}


# Tes: auth-url Drive/Gmail menjawab 503 jelas bila OAuth belum diatur.
def test_auth_url_error_saat_belum_diatur():
    for layanan in ("drive", "gmail"):
        r = client.get(f"/api/{layanan}/auth-url", params={"email": EMAIL})
        assert r.status_code == 503
        assert "GOOGLE_CLIENT_ID" in r.json()["detail"]


# Tes: auth-url Drive memakai redirect URI bersama, state berawalan
# layanan, dan scope drive.readonly.
def test_auth_url_drive_terbentuk():
    _atur_kredensial_dummy()
    r = client.get("/api/drive/auth-url", params={"email": EMAIL})
    assert r.status_code == 200
    query = parse_qs(urlparse(r.json()["url"]).query)
    assert query["state"] == [f"drive:{EMAIL}"]
    assert query["redirect_uri"] == ["http://localhost:8000/api/calendar/callback"]
    assert "drive.readonly" in query["scope"][0]


# Tes: auth-url Gmail memakai redirect URI bersama, state berawalan
# layanan, dan scope gmail.readonly.
def test_auth_url_gmail_terbentuk():
    _atur_kredensial_dummy()
    r = client.get("/api/gmail/auth-url", params={"email": EMAIL})
    assert r.status_code == 200
    query = parse_qs(urlparse(r.json()["url"]).query)
    assert query["state"] == [f"gmail:{EMAIL}"]
    assert query["redirect_uri"] == ["http://localhost:8000/api/calendar/callback"]
    assert "gmail.readonly" in query["scope"][0]


# Tes: callback bersama menyimpan token Drive per layanan, bukan ke kalender.
def test_callback_drive_menyimpan_per_layanan(monkeypatch):
    _atur_kredensial_dummy()
    monkeypatch.setattr(
        drive_google,
        "exchange_code",
        lambda code, state=None: {
            "access_token": "akses-dummy",
            "refresh_token": "refresh-drive",
        },
    )
    r = client.get(
        "/api/calendar/callback",
        params={"code": "kode-dummy", "state": f"drive:{EMAIL}"},
    )
    assert r.status_code == 200
    assert r.json()["connected"] is True
    assert r.json()["email"] == EMAIL
    tersimpan = store.get_credential(EMAIL, "drive")
    assert tersimpan is not None
    assert tersimpan.refresh_token == "refresh-drive"
    # Token Gmail email yang sama tidak ikut terhubung.
    assert store.get_credential(EMAIL, "gmail") is None


# Tes: callback browser Gmail diarahkan ke frontend dengan konektor=gmail.
def test_callback_browser_gmail_redirect(monkeypatch):
    _atur_kredensial_dummy()
    monkeypatch.setattr(
        gmail_google,
        "exchange_code",
        lambda code, state=None: {
            "access_token": "akses-dummy",
            "refresh_token": "refresh-gmail",
        },
    )
    r = client.get(
        "/api/calendar/callback",
        params={"code": "kode-dummy", "state": f"gmail:{EMAIL}"},
        headers={"Accept": "text/html"},
        follow_redirects=False,
    )
    assert r.status_code == 302
    assert "konektor=gmail" in r.headers["location"]
    assert "status=terhubung" in r.headers["location"]
    assert store.get_credential(EMAIL, "gmail") is not None


# Tes: daftar berkas untuk email yang belum menghubungkan Drive menjawab 404.
def test_files_belum_terhubung_404():
    r = client.get("/api/drive/files", params={"email": EMAIL})
    assert r.status_code == 404


# Tes: daftar berkas diambil dari service (di-mock) dan dipetakan ke skema kita.
def test_list_files_dari_service_mock(monkeypatch):
    store.save_credential(EMAIL, "drive", "refresh-dummy")
    files = [
        {
            "id": "file-1",
            "name": "Laporan.pdf",
            "mimeType": "application/pdf",
            "modifiedTime": "2026-12-17T05:00:00.000Z",
            "webViewLink": "https://drive.google.com/file/d/file-1/view",
        }
    ]
    monkeypatch.setattr(
        drive_google, "build_service", lambda refresh_token: FakeDriveService(files)
    )
    r = client.get("/api/drive/files", params={"email": EMAIL})
    assert r.status_code == 200
    body = r.json()
    assert body["email"] == EMAIL
    assert body["files"][0]["name"] == "Laporan.pdf"
    assert body["files"][0]["mime_type"] == "application/pdf"
    assert body["files"][0]["modified_time"] == "2026-12-17T05:00:00.000Z"
    assert body["files"][0]["web_view_link"].endswith("/view")


# Tes: daftar email untuk email yang belum menghubungkan Gmail menjawab 404.
def test_messages_belum_terhubung_404():
    r = client.get("/api/gmail/messages", params={"email": EMAIL})
    assert r.status_code == 404


# Tes: daftar email diambil dari service (di-mock): pengirim, subjek,
# cuplikan, dan waktu terpetakan dengan benar.
def test_list_messages_dari_service_mock(monkeypatch):
    store.save_credential(EMAIL, "gmail", "refresh-dummy")
    pesan = {
        "msg-1": {
            "id": "msg-1",
            "snippet": "Isi cuplikan email",
            "internalDate": "1765958400000",
            "payload": {
                "headers": [
                    {"name": "From", "value": "Pengirim <pengirim@mail.com>"},
                    {"name": "Subject", "value": "Subjek uji"},
                    {"name": "Date", "value": "Thu, 17 Dec 2026 05:00:00 +0000"},
                ]
            },
        }
    }
    monkeypatch.setattr(
        gmail_google, "build_service", lambda refresh_token: FakeGmailService(pesan)
    )
    r = client.get("/api/gmail/messages", params={"email": EMAIL})
    assert r.status_code == 200
    body = r.json()
    assert body["email"] == EMAIL
    assert body["messages"][0]["sender"] == "Pengirim <pengirim@mail.com>"
    assert body["messages"][0]["subject"] == "Subjek uji"
    assert body["messages"][0]["snippet"] == "Isi cuplikan email"
    # internalDate 1765958400000 = 2025-12-17T08:00:00Z.
    assert body["messages"][0]["date"] == "2025-12-17T08:00:00+00:00"


# Tes: status connected per layanan dan putuskan hanya menghapus layanan itu.
def test_status_dan_putuskan_per_layanan():
    _atur_kredensial_dummy()
    store.save_credential(EMAIL, "drive", "refresh-drive")
    store.save_credential(EMAIL, "gmail", "refresh-gmail")

    r = client.get("/api/drive/status", params={"email": EMAIL})
    assert r.json() == {"configured": True, "connected": True, "email": EMAIL}

    r = client.delete("/api/drive/credential", params={"email": EMAIL})
    assert r.status_code == 200
    assert r.json()["connected"] is False
    assert store.get_credential(EMAIL, "drive") is None
    # Gmail email yang sama tetap terhubung.
    assert store.get_credential(EMAIL, "gmail") is not None

    r2 = client.delete("/api/drive/credential", params={"email": EMAIL})
    assert r2.status_code == 404
