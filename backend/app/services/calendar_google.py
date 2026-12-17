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

Mekanik OAuth-nya bersama dengan Drive dan Gmail di app.services.google_oauth
(satu client, satu redirect URI; state polos = Kalender). Tanpa
GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET di .env, calendar_configured
bernilai False dan route menjawab error yang jelas — tidak ada kredensial
yang ditulis di kode.

Catatan test: build_service adalah satu-satunya fungsi yang membuat
service Calendar API, jadi test cukup memonkeypatch fungsi ini untuk
memakai service palsu tanpa memanggil Google beneran.
"""

from datetime import UTC, datetime

from googleapiclient.discovery import build

from app.services import google_oauth

# Scope yang diminta ke user: kelola event + baca kalender.
SCOPES = [
    "https://www.googleapis.com/auth/calendar.events",
    "https://www.googleapis.com/auth/calendar.readonly",
]


# True bila client id dan client secret OAuth Google sudah terisi di .env.
def calendar_configured() -> bool:
    return google_oauth.google_configured()


# Membangun URL halaman persetujuan Google; email user dibawa lewat state.
def build_auth_url(email: str) -> str:
    return google_oauth.build_auth_url(SCOPES, google_oauth.buat_state("calendar", email))


# Menukar authorization code dari callback menjadi token Google.
def exchange_code(code: str, state: str | None = None) -> dict:
    return google_oauth.exchange_code(SCOPES, code, state=state)


# Membangun service Calendar API v3 dari refresh_token tersimpan.
def build_service(refresh_token: str):
    credentials = google_oauth.build_credentials(refresh_token, SCOPES)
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
