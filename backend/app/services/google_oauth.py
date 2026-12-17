"""Fondasi OAuth Google bersama untuk Kalender, Drive, dan Gmail.

Satu OAuth client (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET di .env) dan
satu redirect URI terdaftar (GOOGLE_REDIRECT_URI, saat ini
http://localhost:8000/api/calendar/callback) dipakai semua layanan
Google VITY. Layanan yang sedang dihubungkan dibedakan lewat parameter
`state`: "drive:<email>" dan "gmail:<email>", sedangkan state berisi
email polos berarti Kalender (format lama, tetap didukung). Dengan
begitu pengguna tidak perlu mendaftarkan redirect URI baru di Google
Cloud Console setiap menambah layanan.

Modul ini hanya berisi mekanik OAuth yang sama untuk semua layanan;
scope dan pemanggilan API tiap layanan ada di modul layanannya
(calendar_google, drive_google, gmail_google).
"""

from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import Flow

from app.core.config import settings

# Alamat token Google, dipakai saat membangun Credentials dari refresh_token.
TOKEN_URI = "https://oauth2.googleapis.com/token"

# Awalan state untuk layanan selain Kalender (Kalender = email polos).
AWALAN_LAYANAN = ("drive", "gmail")


# True bila client id dan client secret OAuth Google sudah terisi di .env.
def google_configured() -> bool:
    return bool(settings.google_client_id) and bool(settings.google_client_secret)


# Membuat state OAuth: "layanan:email" untuk Drive/Gmail, email polos
# untuk Kalender supaya alur lama tidak berubah.
def buat_state(layanan: str, email: str) -> str:
    if layanan == "calendar":
        return email
    return f"{layanan}:{email}"


# Membaca state OAuth menjadi (layanan, email); state tanpa awalan yang
# dikenal dianggap Kalender dengan state sebagai emailnya.
def baca_state(state: str) -> tuple[str, str]:
    for layanan in AWALAN_LAYANAN:
        awalan = f"{layanan}:"
        if state.startswith(awalan):
            return layanan, state[len(awalan) :]
    return "calendar", state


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


# Membuat objek Flow OAuth untuk scope tertentu (state diteruskan ke callback).
def _make_flow(scopes: list[str], state: str | None = None) -> Flow:
    return Flow.from_client_config(
        _client_config(),
        scopes=scopes,
        redirect_uri=settings.google_redirect_uri,
        state=state,
    )


# Membangun URL halaman persetujuan Google untuk scope dan state tertentu.
def build_auth_url(scopes: list[str], state: str) -> str:
    flow = _make_flow(scopes, state=state)
    # access_type=offline + prompt=consent memastikan Google selalu
    # mengeluarkan refresh_token (bukan hanya saat izin pertama).
    url, _state = flow.authorization_url(
        access_type="offline",
        prompt="consent",
        include_granted_scopes="true",
    )
    return url


# Menukar authorization code dari callback menjadi token Google.
def exchange_code(scopes: list[str], code: str, state: str | None = None) -> dict:
    flow = _make_flow(scopes, state=state)
    flow.fetch_token(code=code)
    creds = flow.credentials
    return {
        "access_token": creds.token,
        # Bisa None bila Google tidak mengeluarkan refresh_token baru;
        # route callback menolak kasus ini dengan pesan yang jelas.
        "refresh_token": creds.refresh_token,
    }


# Membangun Credentials dari refresh_token tersimpan untuk scope tertentu.
def build_credentials(refresh_token: str, scopes: list[str]) -> Credentials:
    return Credentials(
        token=None,
        refresh_token=refresh_token,
        token_uri=TOKEN_URI,
        client_id=settings.google_client_id,
        client_secret=settings.google_client_secret,
        scopes=scopes,
    )
