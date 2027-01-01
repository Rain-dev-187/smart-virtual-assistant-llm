# Percobaan rust-anything untuk VITY (1 Januari 2027)

Branch percobaan saja, bukan main. Alat: rust-anything 6.5.0
(github.com/erkamyaman/rust-anything), dijalankan di salinan terpisah
setelah persetujuan Mio atas peringatan pemeriksaan keamanan.

## Hasil analyze

- Backend Python: 54 berkas sumber (3.044 baris), 12 berkas tes, 8 unit.
- 1 unit ready, 4 caution, 3 blocked.
- FastAPI tidak ada padanan Rust-nya: kerangka aplikasi tetap Python.
- Kandidat port adalah unit murni kecil lewat PyO3, seperti RAG Rust yang sudah ada.

## Unit yang dicoba: avatar_svg

`backend/app/services/avatar_svg.py` (render_avatar_svg, murni tanpa impor)
di-bridge ke crate PyO3 `rust/avatar-svg-rs/`, lalu:

- record: 402 kasus terekam, cakupan 26/26 baris (100%), 8/8 hasil kondisi.
- diff: 402/402 kasus cocok persis (exact).
- gate: lolos, termasuk 150 masukan baru (fresh + boundary + perturbed)
  dan canary 8 jawaban diubah semuanya terdeteksi berbeda.
- bench: Python 914 ns/panggilan, Rust lewat jembatan 1.823 ns/panggilan,
  jadi 2,0x lebih lambat. Fungsi sekecil ini tidak layak diport demi kecepatan;
  biaya menyeberang jembatan lebih besar daripada kerjanya.

## Kesimpulan

rust-anything terbukti bisa memeriksa port VITY dengan ketat, tetapi unit
yang layak diport harus lebih besar dan berat hitungan (misalnya pencarian
dokumen, yang sudah Rust). avatar_svg sebaiknya tetap Python; crate ini
disimpan di branch percobaan sebagai bukti dan contoh alur kerja.

Menjalankan ulang: pasang rust-anything, lalu di folder ini
`rust-anything record rust/avatar-svg-rs`,
`rust-anything build rust/avatar-svg-rs`,
`rust-anything diff rust/avatar-svg-rs`,
`rust-anything gate rust/avatar-svg-rs`.
Berkas cases.jsonl (rekaman) tidak ikut di-push; buat ulang dengan record.

## Lanjutan 1 Januari 2027 malam: laporan penuh

Analyze backend+frontend, worth-it, profile, obligations, dan dua
unit tambahan (`tentukan_rute` lolos gate 536/536, 4x lebih cepat;
`batas_login` tidak aman diport sebagian) ada di
`rust/laporan-penuh/LAPORAN-RUST-ANYTHING-VITY.md`.
