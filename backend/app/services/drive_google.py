"""Lapisan integrasi Google Drive (OAuth 2.0 + Drive API v3, baca saja).

Mengikuti pola calendar_google: mekanik OAuth bersama di
app.services.google_oauth (satu client, satu redirect URI terdaftar;
state "drive:<email>" membedakan layanan ini di callback bersama).
Scope hanya drive.readonly — VITY bisa melihat daftar berkas, tidak
bisa mengubah atau menghapus apa pun di Drive user.

Catatan test: build_service satu-satunya pembuat service Drive API,
jadi test cukup memonkeypatch fungsi ini tanpa memanggil Google.
"""

from googleapiclient.discovery import build

from app.services import google_oauth

# Nama layanan untuk state OAuth dan penyimpanan kredensial.
LAYANAN = "drive"

# Scope baca saja: daftar dan metadata berkas, tanpa mengubah isi Drive.
SCOPES = ["https://www.googleapis.com/auth/drive.readonly"]


# True bila client id dan client secret OAuth Google sudah terisi di .env.
def drive_configured() -> bool:
    return google_oauth.google_configured()


# Membangun URL halaman persetujuan Google; state membawa layanan + email.
def build_auth_url(email: str) -> str:
    return google_oauth.build_auth_url(SCOPES, google_oauth.buat_state(LAYANAN, email))


# Menukar authorization code dari callback bersama menjadi token Google.
def exchange_code(code: str, state: str | None = None) -> dict:
    return google_oauth.exchange_code(SCOPES, code, state=state)


# Membangun service Drive API v3 dari refresh_token tersimpan.
def build_service(refresh_token: str):
    credentials = google_oauth.build_credentials(refresh_token, SCOPES)
    return build("drive", "v3", credentials=credentials, cache_discovery=False)


# Merangkum satu berkas Drive menjadi dict sederhana untuk skema API kita.
def _ringkas_berkas(berkas: dict) -> dict:
    return {
        "id": berkas.get("id", ""),
        "name": berkas.get("name", ""),
        "mime_type": berkas.get("mimeType", ""),
        "modified_time": berkas.get("modifiedTime", ""),
        "web_view_link": berkas.get("webViewLink"),
    }


# Mengambil daftar berkas terbaru (paling baru diubah) milik user.
def list_recent_files(refresh_token: str, max_results: int = 10) -> list[dict]:
    service = build_service(refresh_token)
    result = (
        service.files()
        .list(
            pageSize=max_results,
            orderBy="modifiedTime desc",
            q="trashed = false",
            fields="files(id,name,mimeType,modifiedTime,webViewLink)",
        )
        .execute()
    )
    return [_ringkas_berkas(b) for b in result.get("files", [])]
