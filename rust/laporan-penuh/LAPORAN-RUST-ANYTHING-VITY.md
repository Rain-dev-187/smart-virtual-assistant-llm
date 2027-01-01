# Laporan rust-anything untuk VITY (1 Januari 2027, malam)

Branch percobaan terpisah, bukan main. Alat: rust-anything 6.5.0
(github.com/erkamyaman/rust-anything), dijalankan di salinan terpisah
setelah Mio menyetujui lanjut atas peringatan pemeriksaan keamanan.
Tidak ada yang di-enable (dinyalakan) di aplikasi VITY; main tidak diubah.

## Ringkasan

- Yang benar-benar diport ke Rust dan lolos gate: `tentukan_rute`
  (penentu rute chat web/dokumen/chat) — 536/536 kasus cocok persis,
  sekitar 4x lebih cepat dari Python (23,1 µs menjadi 5,6 µs per panggilan).
- Yang dicoba tapi TIDAK aman diport sebagian: `batas_login`
  (kunci OTP). Alasannya di bawah.
- Yang sudah ada sebelumnya: `avatar_svg` cocok 402/402 tapi 2x lebih
  lambat, jadi tetap Python.
- Kesimpulan alatnya sendiri (worth-it): untuk beban lokal VITY,
  pertahankan aslinya — kode VITY sendiri hanya 6% waktu jalan,
  sisanya impor pustaka dan I/O. Port `tentukan_rute` tetap berguna
  sebagai bukti dan cadangan, bukan kebutuhan kecepatan sekarang.

## 1. analyze

Backend Python: 54 berkas sumber (3.044 baris), 12 berkas tes, 8 unit —
1 ready, 4 caution, 3 blocked.

- Blocked: `app/`, `app/api/`, `app/api/routes/` — FastAPI tidak ada
  padanan Rust-nya, kerangka aplikasi tetap Python.
- Caution: `app/core/`, `app/models/`, `app/schemas/`, `app/services/`
  (nama ekspor ganda `build_auth_url`; dependensi google/openai/
  pymupdf/rapidocr tanpa crate padanan).
- Ready: `app/db/` (404 baris), tapi isinya SQLAlchemy + state,
  bukan hitungan berat.

Frontend: 12 berkas sumber (8.695 baris), 23 berkas UI, 4 unit —
semuanya "keep" (tetap JavaScript/React). UI tidak diport ke Rust.

Dependensi: fastapi tidak ada padanan; sqlalchemy -> sqlx (sebagian);
pydantic -> serde (sebagian, pesan galat validasi akan beda);
passlib -> argon2/bcrypt (bagus); python-jose -> jsonwebtoken (bagus);
google/openai/pymupdf/rapidocr belum diketahui padanannya.

## 2. worth-it dan profile (beban kerja nyata lokal)

Beban: `rust/laporan-penuh/beban-vity.py` — 3.000x tentukan_rute +
render_avatar_svg + tokenisasi, 200x potong_teks + cari TF-IDF,
1.000x batas login. Tanpa jaringan dan tanpa LLM.

- worth-it: "Keep the original". Kode VITY sendiri 6% dari run
  2.158 ms; walau semua kode sendiri jadi nol, run hanya 1,06x
  lebih cepat, di bawah target 1,30x.
- Fungsi terpanas: `tokenisasi` (rag.py) 16% — tapi pencarian
  dokumen RAG sudah Rust lewat PyO3 sejak 31 Desember.
- Berikutnya `tentukan_rute` 10%, `_menyebut_dokumen` 8%.
- Catatan jujur: 54% waktu habis di impor modul llm/openai, dan
  cProfile memperlambat kode banyak-panggilan, jadi angka ini
  gambaran beban uji, bukan lalu lintas produksi.

## 3. Port baru: tentukan_rute (chat_otomatis)

`backend/app/services/chat_otomatis.py` di-bridge per berkas.
`jawab_chat_otomatis` sengaja tetap Python karena memanggil
Tavily/LLM/RAG lewat jaringan. Yang diport hanya `tentukan_rute`,
fungsi murni penentu rute, pola regex disalin persis dari Python
(termasuk dua pola rujukan dokumen dari rag.py).

- record: 536 kasus (250 generated, 156 masukan realistis dari tes
  VITY di `masukan-rute.jsonl`, 129 boundary, 1 search), 0 gagal.
  Cakupan 77/119 baris berkas; baris yang tidak terjangkau adalah
  `jawab_chat_otomatis` yang memang tetap Python.
- diff: 536/536 cocok persis (exact).
- fuzz: 370/370 kasus segar cocok.
- gate: LOLOS — fmt, clippy, cargo test, tanpa unsafe, canary
  8 jawaban diubah semuanya terdeteksi, 148 masukan baru
  (fresh+boundary+perturbed) cocok.
- bench: Python 22.738 ns/panggilan, Rust 5.667 ns/panggilan
  termasuk biaya menyeberang jembatan PyO3 — 4,0x lebih cepat.
  (Percobaan pertama 1,8x lebih lambat karena regex kata khas
  dikompilasi ulang tiap panggilan; setelah dicek manual, jadi 4x.)
- Belum di-enable: menyalakannya di aplikasi adalah keputusan
  terpisah, perlu build modul di laptop Mio dulu.

## 4. Dicoba tapi tidak diport: batas_login (kunci OTP)

`app/services/batas_login.py` di-bridge: hanya `sisa_kunci_otp` dan
`sisa_kunci_minta_kode` yang bisa diport; fungsi pencatatnya
(`catat_otp_salah` dan kawan-kawan) tetap Python karena tidak
mengembalikan nilai.

- record dengan pin-clock: 183 kasus, semuanya menjawab 0, karena
  pencatatnya tidak pernah dipanggil selama perekaman.
- Bukti masalahnya: di Python, sesudah 5x OTP salah,
  `sisa_kunci_otp` menjawab 599 detik. Port Rust yang hanya berisi
  fungsi pembaca akan selalu menjawab 0 karena catatannya terpisah
  dari catatan Python — kunci OTP tidak akan pernah bekerja.
  Itu penurunan keamanan, jadi port ini TIDAK dilanjutkan dan
  TIDAK boleh di-enable sebagian. Kalau mau di-Rust-kan, seluruh
  state batas login harus pindah sekaligus.

Scaffold-nya disimpan di `rust/batas-login-rs/` sebagai bukti,
dengan port.rs yang masih `unimplemented!` dengan sengaja.

## 5. obligations dan map

- obligations backend: 562 kewajiban terinventaris — 458 ekspor,
  35 rute, 19 variabel lingkungan, 50 jalur galat eksplisit;
  5 keluarga belum terenumerasi penuh (paket google/openai/dll
  tidak dikenal alatnya).
- map: dari 9 unit, 1 unit terport dan gate lolos pada saat map
  dijalankan (avatar_svg); crate chat-otomatis dibuat sesudahnya.
- selftest alatnya sendiri dihentikan karena lama; bukan bagian
  dari VITY dan tidak memengaruhi hasil di atas.

## Kesimpulan untuk Mio

1. VITY tidak bisa jadi full Rust: FastAPI dan React tetap di
   bahasanya. Yang bisa di-Rust-kan adalah unit hitungan murni
   lewat PyO3, seperti RAG yang sudah jalan.
2. `tentukan_rute` terbukti bisa diport dengan hasil persis sama
   dan 4x lebih cepat, tapi rute chat bukan titik lambat VITY
   (yang lambat adalah panggilan LLM/jaringan), jadi belum perlu
   dinyalakan untuk UAS.
3. `batas_login` jangan diport sebagian — bahaya keamanan.
4. `avatar_svg` tetap Python (2x lebih lambat di Rust).
5. Semua hasil ada di branch percobaan terpisah; main tidak berubah
   dan tidak ada yang di-enable.
