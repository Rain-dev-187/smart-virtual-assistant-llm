import os
from urllib.parse import parse_qs, urlparse

# Pakai SQLite lokal untuk test (sebelum app diimpor & engine dibuat)
os.environ.setdefault("DATABASE_URL", "sqlite:///./test_avatar.db")

from fastapi.testclient import TestClient

from app.core.config import settings
from app.db import calendar_store as store
from app.main import app
from app.services import calendar_google

client = TestClient(app)

EMAIL = "user@mail.com"


# Request palsu ala googleapiclient: execute() langsung mengembalikan hasil tetap.
class FakeRequest:
    # Menyimpan hasil yang akan dikembalikan execute().
    def __init__(self, hasil):
        self._hasil = hasil

    # Meniru .execute() pada request googleapiclient.
    def execute(self):
        return self._hasil


# Service Calendar palsu: meniru rantai events().list()/insert() tanpa jaringan.
class FakeCalendarService:
    # items: daftar event mentah ala Google yang dikembalikan list().
    def __init__(self, items=None):
        self._items = items or []

    # Meniru service.events() yang mengembalikan resource events itu sendiri.
    def events(self):
        return self

    # Meniru events().list(): selalu mengembalikan items yang disiapkan test.
    def list(self, **kwargs):
        return FakeRequest({"items": self._items})

    # Meniru events().insert(): menggemakan body dengan id + htmlLink baru.
    def insert(self, calendarId=None, body=None):
        return FakeRequest(
            {
                "id": "evt-baru-123",
                "summary": body["summary"],
                "start": body["start"],
                "end": body["end"],
                "htmlLink": "https://calendar.google.com/event?eid=evt-baru-123",
            }
        )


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


# Tes: auth-url menjawab 503 dengan pesan jelas bila OAuth belum diatur di .env.
def test_auth_url_error_saat_belum_diatur():
    r = client.get("/api/calendar/auth-url", params={"email": EMAIL})
    assert r.status_code == 503
    assert "GOOGLE_CLIENT_ID" in r.json()["detail"]


# Tes: auth-url terbentuk memakai client id dan membawa email sebagai state.
def test_auth_url_terbentuk_saat_diatur():
    _atur_kredensial_dummy()
    r = client.get("/api/calendar/auth-url", params={"email": EMAIL})
    assert r.status_code == 200

    url = r.json()["url"]
    assert url.startswith("https://accounts.google.com/")
    query = parse_qs(urlparse(url).query)
    assert query["client_id"] == ["client-dummy"]
    assert query["state"] == [EMAIL]
    assert query["access_type"] == ["offline"]


# Tes: callback menukar code (di-mock) lalu menyimpan refresh_token per email.
def test_callback_menyimpan_kredensial(monkeypatch):
    _atur_kredensial_dummy()
    # Fungsi tukar token di-mock supaya tidak memanggil Google beneran.
    monkeypatch.setattr(
        calendar_google,
        "exchange_code",
        lambda code, state=None: {
            "access_token": "akses-dummy",
            "refresh_token": "refresh-dummy",
        },
    )

    r = client.get(
        "/api/calendar/callback", params={"code": "kode-dummy", "state": EMAIL}
    )
    assert r.status_code == 200
    assert r.json()["connected"] is True
    assert r.json()["email"] == EMAIL

    tersimpan = store.get_credential(EMAIL)
    assert tersimpan is not None
    assert tersimpan.refresh_token == "refresh-dummy"


# Tes: callback ditolak bila Google tidak memberikan refresh token.
def test_callback_tanpa_refresh_token_ditolak(monkeypatch):
    _atur_kredensial_dummy()
    monkeypatch.setattr(
        calendar_google,
        "exchange_code",
        lambda code, state=None: {"access_token": "akses-dummy", "refresh_token": None},
    )

    r = client.get(
        "/api/calendar/callback", params={"code": "kode-dummy", "state": EMAIL}
    )
    assert r.status_code == 400
    assert store.get_credential(EMAIL) is None


# Tes: daftar event untuk email yang belum menghubungkan kalender menjawab 404.
def test_events_belum_terhubung_404():
    r = client.get("/api/calendar/events", params={"email": "belum@mail.com"})
    assert r.status_code == 404


# Tes: daftar event diambil dari service (di-mock) dan dipetakan ke skema kita.
def test_list_events_dari_service_mock(monkeypatch):
    store.save_credential(EMAIL, "refresh-dummy")
    items = [
        {
            "id": "evt-1",
            "summary": "Rapat tim",
            "start": {"dateTime": "2026-12-10T09:00:00+07:00"},
            "end": {"dateTime": "2026-12-10T10:00:00+07:00"},
            "htmlLink": "https://calendar.google.com/event?eid=evt-1",
        }
    ]
    # Pembuat service di-monkeypatch: lapisan Google tidak pernah dipanggil.
    monkeypatch.setattr(
        calendar_google, "build_service", lambda refresh_token: FakeCalendarService(items)
    )

    r = client.get("/api/calendar/events", params={"email": EMAIL})
    assert r.status_code == 200
    body = r.json()
    assert body["email"] == EMAIL
    assert len(body["events"]) == 1
    assert body["events"][0]["id"] == "evt-1"
    assert body["events"][0]["summary"] == "Rapat tim"
    assert body["events"][0]["start"] == "2026-12-10T09:00:00+07:00"


# Tes: membuat event meneruskan data ke service (di-mock) dan mengembalikan id + link.
def test_create_event_via_service_mock(monkeypatch):
    store.save_credential(EMAIL, "refresh-dummy")
    monkeypatch.setattr(
        calendar_google, "build_service", lambda refresh_token: FakeCalendarService()
    )

    r = client.post(
        "/api/calendar/events",
        json={
            "email": EMAIL,
            "summary": "Demo VITY",
            "start": "2026-12-11T13:00:00+07:00",
            "end": "2026-12-11T14:00:00+07:00",
        },
    )
    assert r.status_code == 200
    body = r.json()
    assert body["id"] == "evt-baru-123"
    assert body["summary"] == "Demo VITY"
    assert body["html_link"] == "https://calendar.google.com/event?eid=evt-baru-123"


# Tes: route events menolak request tanpa X-API-Key saat API_KEY diatur.
def test_events_menolak_tanpa_api_key():
    settings.api_key = "rahasia123"
    store.save_credential(EMAIL, "refresh-dummy")

    r = client.get("/api/calendar/events", params={"email": EMAIL})
    assert r.status_code == 401
    r2 = client.get(
        "/api/calendar/events",
        params={"email": EMAIL},
        headers={"X-API-Key": "salah"},
    )
    assert r2.status_code == 401


# Tes: status jujur saat kredensial OAuth belum diisi dan email belum terhubung.
def test_status_belum_diatur_dan_belum_terhubung():
    r = client.get("/api/calendar/status", params={"email": EMAIL})
    assert r.status_code == 200
    assert r.json() == {"configured": False, "connected": False, "email": EMAIL}


# Tes: status connected=True hanya untuk email yang kredensialnya tersimpan.
def test_status_terhubung_setelah_kredensial_tersimpan():
    _atur_kredensial_dummy()
    store.save_credential(EMAIL, "refresh-dummy")

    r = client.get("/api/calendar/status", params={"email": EMAIL})
    assert r.json() == {"configured": True, "connected": True, "email": EMAIL}
    r2 = client.get("/api/calendar/status", params={"email": "lain@mail.com"})
    assert r2.json()["connected"] is False
    # Tanpa email, connected selalu False (frontend belum tahu email user).
    r3 = client.get("/api/calendar/status")
    assert r3.json()["connected"] is False


# Tes: callback dari browser diarahkan kembali ke frontend, bukan berhenti di JSON.
def test_callback_browser_redirect_ke_frontend(monkeypatch):
    _atur_kredensial_dummy()
    monkeypatch.setattr(
        calendar_google,
        "exchange_code",
        lambda code, state=None: {
            "access_token": "akses-dummy",
            "refresh_token": "refresh-dummy",
        },
    )

    r = client.get(
        "/api/calendar/callback",
        params={"code": "kode-dummy", "state": EMAIL},
        headers={"Accept": "text/html"},
        follow_redirects=False,
    )
    assert r.status_code == 302
    assert r.headers["location"].startswith("http://localhost:5173?")
    assert "konektor=kalender" in r.headers["location"]
    assert "status=terhubung" in r.headers["location"]
    assert store.get_credential(EMAIL) is not None


# Tes: kegagalan callback di browser juga kembali ke frontend dengan pesan jujur.
def test_callback_browser_gagal_redirect_dengan_pesan(monkeypatch):
    _atur_kredensial_dummy()
    monkeypatch.setattr(
        calendar_google,
        "exchange_code",
        lambda code, state=None: {"access_token": "akses-dummy", "refresh_token": None},
    )

    r = client.get(
        "/api/calendar/callback",
        params={"code": "kode-dummy", "state": EMAIL},
        headers={"Accept": "text/html"},
        follow_redirects=False,
    )
    assert r.status_code == 302
    assert "status=gagal" in r.headers["location"]
    assert store.get_credential(EMAIL) is None


# Tes: putuskan koneksi menghapus kredensial; email tak terhubung menjawab 404.
def test_putuskan_koneksi_menghapus_kredensial():
    store.save_credential(EMAIL, "refresh-dummy")

    r = client.delete("/api/calendar/credential", params={"email": EMAIL})
    assert r.status_code == 200
    assert r.json()["connected"] is False
    assert store.get_credential(EMAIL) is None

    r2 = client.delete("/api/calendar/credential", params={"email": EMAIL})
    assert r2.status_code == 404
