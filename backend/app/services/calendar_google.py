"""Lapisan integrasi Google Calendar (OAuth 2.0 + Calendar API v3).

Alur hubungkan kalender:
1. Frontend meminta URL otorisasi lewat build_auth_url (email user dibawa
   sebagai parameter `state` supaya callback tahu token ini milik siapa).
2. User menyetujui akses di halaman Google, lalu Google mengarahkan balik
   ke google_redirect_uri dengan `code` dan `state`.
3. exchange_code menukar `code` menjadi token; refresh_token-nya disimpan
   ke database (app.db.calendar_store) oleh route callback.
4. list_upcoming_events / create_event memakai refresh_token tersimpan
   untuk memanggil Calendar API atas nama user.

Tanpa GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET di .env, calendar_configured
bernilai False dan route menjawab error yang jelas — tidak ada kredensial
yang ditulis di kode.

Catatan test: build_service adalah satu-satunya fungsi yang membuat
service Calendar API, jadi test cukup memonkeypatch fungsi ini untuk
memakai service palsu tanpa memanggil Google beneran.
"""

from datetime import UTC, datetime

from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import Flow
from googleapiclient.discovery import build

from app.core.config import settings

# Scope yang diminta ke user: kelola event + baca kalender.
SCOPES = [
    "https://www.googleapis.com/auth/calendar.events",
    "https://www.googleapis.com/auth/calendar.readonly",
]

# Alamat token Google, dipakai saat membangun Credentials dari refresh_token.
TOKEN_URI = "https://oauth2.googleapis.com/token"


# True bila client id dan client secret OAuth Google sudah terisi di .env.
def calendar_configured() -> bool:
    return bool(settings.google_client_id) and bool(settings.google_client_secret)


# Konfigurasi klien OAuth dalam format dict yang dimengerti google-auth-oauthlib.
def _client_config() -> dict:
    return {
        "web": {
            "client_id": settings.google_client_id,
            "client_secret": settings.google_client_secret,
            "auth_uri": "https://accounts.google.com/o/oauth2/auth",
            "token_uri": TOKEN_URI,
            "redirect_uris": [settings.google_redirect_uri],
        }
    }


# Membuat objek Flow OAuth dari konfigurasi .env (state diteruskan ke callback).
def _make_flow(state: str | None = None) -> Flow:
    return Flow.from_client_config(
        _client_config(),
        scopes=SCOPES,
        redirect_uri=settings.google_redirect_uri,
        state=state,
    )


# Membangun URL halaman persetujuan Google; email user dibawa lewat state.
def build_auth_url(email: str) -> str:
    flow = _make_flow(state=email)
    # access_type=offline + prompt=consent memastikan Google selalu
    # mengeluarkan refresh_token (bukan hanya saat izin pertama).
    url, _state = flow.authorization_url(
        access_type="offline",
        prompt="consent",
        include_granted_scopes="true",
    )
    return url


# Menukar authorization code dari callback menjadi token Google.
def exchange_code(code: str, state: str | None = None) -> dict:
    flow = _make_flow(state=state)
    flow.fetch_token(code=code)
    creds = flow.credentials
    return {
        "access_token": creds.token,
        # Bisa None bila Google tidak mengeluarkan refresh_token baru;
        # route callback menolak kasus ini dengan pesan yang jelas.
        "refresh_token": creds.refresh_token,
    }


# Membangun service Calendar API v3 dari refresh_token tersimpan.
def build_service(refresh_token: str):
    credentials = Credentials(
        token=None,
        refresh_token=refresh_token,
        token_uri=TOKEN_URI,
        client_id=settings.google_client_id,
        client_secret=settings.google_client_secret,
        scopes=SCOPES,
    )
    return build("calendar", "v3", credentials=credentials, cache_discovery=False)


# Merangkum satu event Google menjadi dict sederhana untuk skema API kita.
def _ringkas_event(event: dict) -> dict:
    # Event seharian penuh memakai field "date", event berjam memakai "dateTime".
    start = event.get("start", {})
    end = event.get("end", {})
    return {
        "id": event.get("id", ""),
        "summary": event.get("summary", ""),
        "start": start.get("dateTime") or start.get("date") or "",
        "end": end.get("dateTime") or end.get("date") or "",
        "html_link": event.get("htmlLink"),
    }


# Mengambil daftar event mendatang dari kalender utama (primary) user.
def list_upcoming_events(refresh_token: str, max_results: int = 10) -> list[dict]:
    service = build_service(refresh_token)
    # timeMin wajib diisi agar hanya event dari sekarang ke depan yang diambil.
    time_min = datetime.now(UTC).isoformat().replace("+00:00", "Z")
    result = (
        service.events()
        .list(
            calendarId="primary",
            timeMin=time_min,
            maxResults=max_results,
            singleEvents=True,
            orderBy="startTime",
        )
        .execute()
    )
    return [_ringkas_event(e) for e in result.get("items", [])]


# Membuat event baru di kalender utama user; kembalikan ringkasan event hasilnya.
def create_event(
    refresh_token: str, summary: str, start: str, end: str
) -> dict:
    service = build_service(refresh_token)
    body = {
        "summary": summary,
        "start": {"dateTime": start},
        "end": {"dateTime": end},
    }
    created = service.events().insert(calendarId="primary", body=body).execute()
    return _ringkas_event(created)
