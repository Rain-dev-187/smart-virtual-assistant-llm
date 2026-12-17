"""Lapisan integrasi Gmail (OAuth 2.0 + Gmail API v1, baca saja).

Mengikuti pola calendar_google: mekanik OAuth bersama di
app.services.google_oauth (satu client, satu redirect URI terdaftar;
state "gmail:<email>" membedakan layanan ini di callback bersama).
Scope hanya gmail.readonly — VITY bisa membaca daftar email terbaru,
tidak bisa mengirim, menghapus, atau mengubah email user.

Catatan test: build_service satu-satunya pembuat service Gmail API,
jadi test cukup memonkeypatch fungsi ini tanpa memanggil Google.
"""

from datetime import UTC, datetime

from googleapiclient.discovery import build

from app.services import google_oauth

# Nama layanan untuk state OAuth dan penyimpanan kredensial.
LAYANAN = "gmail"

# Scope baca saja: lihat email, tanpa mengirim atau mengubah apa pun.
SCOPES = ["https://www.googleapis.com/auth/gmail.readonly"]


# True bila client id dan client secret OAuth Google sudah terisi di .env.
def gmail_configured() -> bool:
    return google_oauth.google_configured()


# Membangun URL halaman persetujuan Google; state membawa layanan + email.
def build_auth_url(email: str) -> str:
    return google_oauth.build_auth_url(SCOPES, google_oauth.buat_state(LAYANAN, email))


# Menukar authorization code dari callback bersama menjadi token Google.
def exchange_code(code: str, state: str | None = None) -> dict:
    return google_oauth.exchange_code(SCOPES, code, state=state)


# Membangun service Gmail API v1 dari refresh_token tersimpan.
def build_service(refresh_token: str):
    credentials = google_oauth.build_credentials(refresh_token, SCOPES)
    return build("gmail", "v1", credentials=credentials, cache_discovery=False)


# Mengambil satu header (mis. From/Subject) dari metadata pesan Gmail.
def _header(pesan: dict, nama: str) -> str:
    headers = pesan.get("payload", {}).get("headers", [])
    for header in headers:
        if header.get("name", "").lower() == nama.lower():
            return header.get("value", "")
    return ""


# Merangkum satu pesan Gmail menjadi dict sederhana untuk skema API kita.
def _ringkas_pesan(pesan: dict) -> dict:
    # internalDate berupa milidetik epoch; ubah ke ISO 8601 UTC.
    tanggal = ""
    if pesan.get("internalDate"):
        try:
            tanggal = datetime.fromtimestamp(
                int(pesan["internalDate"]) / 1000, tz=UTC
            ).isoformat()
        except (ValueError, OverflowError):
            tanggal = ""
    return {
        "id": pesan.get("id", ""),
        "sender": _header(pesan, "From"),
        "subject": _header(pesan, "Subject"),
        "snippet": pesan.get("snippet", ""),
        "date": tanggal or _header(pesan, "Date"),
    }


# Mengambil daftar email terbaru di kotak masuk user (metadata saja).
def list_recent_messages(refresh_token: str, max_results: int = 10) -> list[dict]:
    service = build_service(refresh_token)
    daftar = (
        service.users()
        .messages()
        .list(userId="me", maxResults=max_results, labelIds=["INBOX"])
        .execute()
    )
    hasil = []
    for ringkas in daftar.get("messages", []):
        # Ambil metadata tiap pesan (pengirim/subjek), bukan isi penuhnya.
        pesan = (
            service.users()
            .messages()
            .get(
                userId="me",
                id=ringkas["id"],
                format="metadata",
                metadataHeaders=["From", "Subject", "Date"],
            )
            .execute()
        )
        hasil.append(_ringkas_pesan(pesan))
    return hasil
