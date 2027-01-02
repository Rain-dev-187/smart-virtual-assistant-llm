# Percobaan Skill Blood untuk VITY — 2 Januari 2027

Branch terpisah `fork-blood-vity`, main tidak disentuh, tidak ada yang
di-enable di aplikasi. Compiler Blood **tidak diinstal**: aturan skill
Blood (`~/workspace/custom-skills/blood/`) mewajibkan persetujuan
terpisah Mio untuk instal compiler, dan contoh di skill bersifat
ilustratif belum terverifikasi compiler. Jadi percobaan ini
markdown-only: satu port ilustratif unit murni + penilaian kecocokan
per bagian VITY.

## Yang dicoba

`blood/avatar.blood` — port logika murni `avatar_svg.py`
(kelas grup, percikan, kacamata, topi bawaan) ditulis memakai model
mental skill Blood: enum untuk topi/keadaan, `match`, fungsi murni
tanpa `needs`/`fails` karena tidak menyentuh layanan apa pun.
Catatan jujur: belum `blood check`/`blood test`/`blood lint`, sintaks
persisnya (mis. pola `match` enum) belum terverifikasi versi terpin.

Temuan kecil tapi nyata: di Python topi tak dikenal jatuh diam-diam ke
toga (`HATS.get(hat, HATS["toga"])`); enum Blood membuat keadaan tak
dikenal tidak bisa dinyatakan. Itu nilai plus tipe ketatnya — untuk
unit sekecil ini.

Unit berikutnya yang kemarin lolos di rust-anything, `tentukan_rute`,
**tidak** bisa diport dengan yakin dari skill ini: ia bertumpu pada
regex, dan skill Blood tidak memberi API regex/stdin yang terverifikasi.
Menebak nama stdlib persis yang dilarang skill-nya sendiri.

## Penilaian per bagian VITY

| Bagian VITY | Cocok Blood? | Alasan |
|---|---|---|
| Backend FastAPI (54 berkas Python) | Tidak | Tidak ada padanan framework web Blood yang matang; kerangka tetap Python, sama seperti kesimpulan rust-anything. |
| Frontend React/Vite | Tidak | Blood bisa WebAssembly, tapi tidak ada ekosistem UI; UI dalam aplikasi kerjaan Dzikri, jangan disentuh. |
| RAG TF-IDF | Tidak perlu | Sudah Rust lewat PyO3, 230× lebih cepat, terverifikasi 146 tes. Blood tidak punya jembatan Python sematang PyO3. |
| LLM NexRouter, Tavily, Google (jaringan/TLS) | **Berbahaya** | Crypto/TLS Blood belum diaudit, upstream sendiri bilang jangan untuk produksi. VITY memegang kunci API dan token Google. |
| OTP email + batas login (auth) | **Berbahaya** | Sama: auth di atas crypto belum diaudit + checker ownership diakui masih menerima sebagian program tidak aman. Kemarin batas_login saja tidak aman diport sebagian ke Rust. |
| Database SQLAlchemy/SQLite/PostgreSQL | Tidak | Tidak ada ORM/driver matang; skema dan migrasi harus ditulis ulang tanpa jaminan. |
| Unit murni kecil (avatar_svg) | Bisa, tak berguna | Kemarin versi Rust-nya saja 2,0× lebih lambat dari Python; Blood menambah compiler pre-alpha tanpa keuntungan terukur. |

## Risiko bahasa (dari skill/README, bukan karangan)

- Early pre-alpha 0.0.x: tanpa jaminan kompatibilitas sebelum 1.0,
  sintaks dan stdlib berubah antar rilis; skill komunitas terpin
  v0.0.23–v0.0.26 yang berbeda-beda.
- Crypto/TLS belum diaudit — penolakan paling keras untuk VITY yang
  punya OTP, JWT, dan kunci API.
- Checker ownership masih bisa menerima program tidak aman.
- Dukungan Windows eksperimental — laptop demo UAS Mio Windows.
- Tim VITY (5 orang) tidak ada yang bisa membaca Blood; UAS Februari
  2027 dan judul sempro Mio soal RAG hybrid, bukan bahasa baru.

## Kesimpulan

**Tidak cocok untuk VITY**, lebih tidak cocok daripada rust-anything:
rust-anything setidaknya menargetkan unit Python yang ada dan
memverifikasi kesetaraan; Blood meminta compiler pre-alpha baru,
tanpa jembatan Python matang, dengan TLS belum diaudit untuk aplikasi
yang memegang auth dan kunci API. Yang berat di VITY sudah Rust.
Blood layak jadi bahan bacaan/eksperimen pribadi semester 6 kalau Mio
penasaran, bukan masuk VITY sebelum UAS.

Kalau Mio tetap mau bukti compiler: langkah berikutnya instal compiler
Blood versi terpin di mesin Mia (butuh persetujuan eksplisit Mio
setelah peringatan ini), lalu `blood check` berkas percobaan ini di
branch yang sama.
