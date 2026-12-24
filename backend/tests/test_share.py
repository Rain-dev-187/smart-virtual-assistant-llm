import os

# Pakai SQLite lokal untuk test (sebelum app diimpor & engine dibuat)
os.environ.setdefault("DATABASE_URL", "sqlite:///./test_share.db")

from fastapi.testclient import TestClient
from google.oauth2 import service_account

from app.api.routes import share
from app.core.config import settings
from app.main import app

client = TestClient(app)

# Bytes gambar PNG buatan (header PNG + isi dummy) — cukup untuk uji unggah.
PNG_KECIL = b"\x89PNG\r\n\x1a\n" + b"isi-gambar-uji" * 4


# Persiapan tiap tes: matikan auth (mode dev) seperti pola test_chat.
def setup_function():
    # Tiap test mulai dari auth mati supaya fokus ke perilaku share.
    settings.api_key = ""


# Meniru objek request googleapiclient yang hasilnya diambil lewat execute().
class PermintaanPalsu:
    # Simpan hasil yang akan dikembalikan execute().
    def __init__(self, hasil):
        self._hasil = hasil

    # Kembalikan hasil yang sudah disiapkan tes.
    def execute(self):
        return self._hasil


# Meniru resource files() Drive: create() mencatat kwargs lalu menjawab sukses.
class FilesPalsu:
    # Siapkan penampung panggilan create().
    def __init__(self, induk):
        self._induk = induk

    # Catat kwargs create() dan balas file berisi id + webViewLink.
    def create(self, **kwargs):
        self._induk.panggilan_files_create.append(kwargs)
        return PermintaanPalsu(
            {
                "id": "file-uji-123",
                "webViewLink": "https://drive.google.com/file/d/file-uji-123/view",
            }
        )


# Meniru resource permissions() Drive: create() mencatat kwargs untuk diperiksa tes.
class PermissionsPalsu:
    # Siapkan penampung panggilan create().
    def __init__(self, induk):
        self._induk = induk

    # Catat kwargs create() (fileId + body) lalu balas kosong.
    def create(self, **kwargs):
        self._induk.panggilan_permissions_create.append(kwargs)
        return PermintaanPalsu({})


# Meniru service Google Drive hasil build(): punya files() dan permissions().
class DrivePalsu:
    # Siapkan daftar penampung semua panggilan yang masuk.
    def __init__(self):
        self.panggilan_files_create = []
        self.panggilan_permissions_create = []

    # Kembalikan resource files() palsu.
    def files(self):
        return FilesPalsu(self)

    # Kembalikan resource permissions() palsu.
    def permissions(self):
        return PermissionsPalsu(self)


# Pasang Drive palsu: kunci dummy dibuat, pembuatan kredensial & service di-patch.
def pasang_drive_palsu(monkeypatch, tmp_path):
    # Tulis file kunci dummy lalu arahkan konstanta KUNCI share.py ke file itu.
    kunci = tmp_path / "service-account.json"
    kunci.write_text("{}")
    monkeypatch.setattr(share, "KUNCI", str(kunci))
    # Lewati pembacaan kredensial asli: from_service_account_file diganti lambda.
    monkeypatch.setattr(
        service_account.Credentials,
        "from_service_account_file",
        classmethod(lambda cls, filename, scopes=None: object()),
    )
    # Ganti build() googleapiclient agar mengembalikan DrivePalsu, bukan klien asli.
    drive = DrivePalsu()
    monkeypatch.setattr(
        "googleapiclient.discovery.build", lambda *args, **kwargs: drive
    )
    return drive


# Tes: tanpa file kunci service account, endpoint menjawab 503 dan tidak mengunggah.
def test_share_503_tanpa_kunci(monkeypatch, tmp_path):
    # Arahkan KUNCI ke path yang pasti tidak ada supaya hasilnya deterministik.
    monkeypatch.setattr(share, "KUNCI", str(tmp_path / "tidak-ada.json"))
    r = client.post(
        "/api/share", files={"file": ("gambar.png", PNG_KECIL, "image/png")}
    )
    assert r.status_code == 503
    assert "service-account.json" in r.json()["detail"]


# Tes: unggah gambar kecil sukses, respons berisi url, dan izin publik disetel.
def test_share_berhasil_dan_izin_publik(monkeypatch, tmp_path):
    drive = pasang_drive_palsu(monkeypatch, tmp_path)
    r = client.post(
        "/api/share", files={"file": ("gambar.png", PNG_KECIL, "image/png")}
    )
    assert r.status_code == 200
    assert r.json() == {
        "url": "https://drive.google.com/file/d/file-uji-123/view"
    }
    # File dibuat di Drive dengan nama sesuai nama file yang diunggah.
    assert len(drive.panggilan_files_create) == 1
    assert drive.panggilan_files_create[0]["body"]["name"] == "gambar.png"
    # Izin publik "anyone with the link can view" disetel pada file yang sama.
    assert len(drive.panggilan_permissions_create) == 1
    izin = drive.panggilan_permissions_create[0]
    assert izin["fileId"] == "file-uji-123"
    assert izin["body"] == {"type": "anyone", "role": "reader"}


# Tes: file kosong ditolak 400 (setelah lolos cek kunci, sebelum panggil Drive).
def test_share_file_kosong_400(monkeypatch, tmp_path):
    pasang_drive_palsu(monkeypatch, tmp_path)
    r = client.post("/api/share", files={"file": ("gambar.png", b"", "image/png")})
    assert r.status_code == 400


# Tes: file di atas 20 MB ditolak 413.
def test_share_file_terlalu_besar_413(monkeypatch, tmp_path):
    pasang_drive_palsu(monkeypatch, tmp_path)
    besar = b"x" * (share.BATAS_BYTE + 1)
    r = client.post("/api/share", files={"file": ("besar.png", besar, "image/png")})
    assert r.status_code == 413


# Tes: bila API_KEY diatur, request tanpa/salah header X-API-Key ditolak 401.
def test_share_tanpa_api_key_401(monkeypatch, tmp_path):
    # Nyalakan auth lewat settings (monkeypatch memulihkannya selepas tes).
    monkeypatch.setattr(settings, "api_key", "kunci-benar")
    # Arahkan KUNCI ke path tak-ada: request yang lolos auth akan berhenti di 503,
    # jadi 503 di sini justru bukti header diterima.
    monkeypatch.setattr(share, "KUNCI", str(tmp_path / "tidak-ada.json"))
    berkas = {"file": ("gambar.png", PNG_KECIL, "image/png")}

    r = client.post("/api/share", files=berkas)
    assert r.status_code == 401

    r = client.post("/api/share", files=berkas, headers={"X-API-Key": "salah"})
    assert r.status_code == 401

    r = client.post(
        "/api/share", files=berkas, headers={"X-API-Key": "kunci-benar"}
    )
    assert r.status_code == 503


# Tes: berkas bukan gambar ditolak 415 walau content-type mengaku gambar.
def test_share_bukan_gambar_415(monkeypatch, tmp_path):
    pasang_drive_palsu(monkeypatch, tmp_path)
    r = client.post(
        "/api/share", files={"file": ("jahat.png", b"#!/bin/sh\necho halo", "image/png")}
    )
    assert r.status_code == 415


# Tes: content-type yang tidak cocok dengan magic bytes ditolak 415.
def test_share_content_type_tidak_cocok_415(monkeypatch, tmp_path):
    pasang_drive_palsu(monkeypatch, tmp_path)
    r = client.post(
        "/api/share", files={"file": ("gambar.jpg", PNG_KECIL, "image/jpeg")}
    )
    assert r.status_code == 415
