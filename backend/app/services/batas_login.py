"""Batas percobaan login dan permintaan kode OTP.

Catatan disimpan di memori proses: cukup untuk satu server lokal dan
mudah diuji. Bila nanti server berjalan banyak proses, pindahkan
catatan ini ke database atau Redis.
"""

import time
from collections import defaultdict

# Batas yang dipakai: 5 kali OTP salah lalu kunci 10 menit;
# permintaan kode maksimal 3 kali per 10 menit per email/IP.
MAKS_OTP_SALAH = 5
MAKS_MINTA_KODE = 3
JENDELA_DETIK = 600

# Catatan waktu kejadian per kunci (email atau IP).
_otp_salah: dict[str, list[float]] = defaultdict(list)
_minta_kode: dict[str, list[float]] = defaultdict(list)


# Membuang catatan yang sudah keluar dari jendela waktu.
def _bersihkan(catatan: list[float], sekarang: float) -> list[float]:
    return [t for t in catatan if sekarang - t < JENDELA_DETIK]


# Menghitung sisa detik kunci untuk satu catatan; 0 bila tidak terkunci.
def _sisa_kunci(catatan: list[float], batas: int, sekarang: float) -> int:
    aktif = _bersihkan(catatan, sekarang)
    if len(aktif) < batas:
        return 0
    return max(1, int(JENDELA_DETIK - (sekarang - aktif[0])))


# Memeriksa apakah email/IP sedang terkunci karena OTP salah berulang.
def sisa_kunci_otp(kunci: str) -> int:
    sekarang = time.time()
    _otp_salah[kunci] = _bersihkan(_otp_salah[kunci], sekarang)
    return _sisa_kunci(_otp_salah[kunci], MAKS_OTP_SALAH, sekarang)


# Mencatat satu percobaan OTP yang salah.
def catat_otp_salah(kunci: str) -> None:
    _otp_salah[kunci].append(time.time())


# Menghapus catatan OTP salah setelah verifikasi berhasil.
def reset_otp_salah(kunci: str) -> None:
    _otp_salah.pop(kunci, None)


# Memeriksa apakah permintaan kode sudah melewati batas.
def sisa_kunci_minta_kode(kunci: str) -> int:
    sekarang = time.time()
    _minta_kode[kunci] = _bersihkan(_minta_kode[kunci], sekarang)
    return _sisa_kunci(_minta_kode[kunci], MAKS_MINTA_KODE, sekarang)


# Mencatat satu permintaan kode OTP.
def catat_minta_kode(kunci: str) -> None:
    _minta_kode[kunci].append(time.time())


# Mengosongkan semua catatan; dipakai tes agar mulai bersih.
def reset_semua() -> None:
    _otp_salah.clear()
    _minta_kode.clear()
