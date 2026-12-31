# VITY — Smart Virtual Assistant (LLM)

Aplikasi web asisten virtual cerdas berbasis *Large Language Model* (LLM) untuk otomatisasi tugas produktivitas: manajemen tugas, penjadwalan dan pengingat, perangkuman teks, penyusunan draf pesan, dan tanya jawab dokumen (RAG).

Penelitian: Program Studi Sistem Informasi, Universitas Kebangsaan Republik Indonesia (2026).

Terakhir diperbarui: 31 Desember 2026.

## Fitur

- **Chat dengan mode otomatis.** VITY memutuskan sendiri apakah pertanyaan dijawab langsung, dicarikan ke internet, atau dijawab dari dokumen yang diunggah. Pengguna tidak wajib menekan chip "Cari web" atau "Tanya dokumen" lebih dulu; kedua chip tetap tersedia sebagai pilihan manual.
- **Pencarian web** memakai Tavily (maksimal 8 hasil, pencarian mendalam), jawaban disertai sumbernya dan diarahkan memakai data terbaru. Bila pertanyaan menyebut tahun tertentu, pencarian dibatasi ke tahun itu.
- **Tanya dokumen (RAG hybrid).** Unggah dokumen `.pdf`, `.txt`, `.md`, atau `.docx`, lalu tanyakan isinya. PDF hasil pindaian dibaca dengan OCR. Pencarian menggabungkan TF-IDF dan embedding semantik Gemini (digabung dengan Reciprocal Rank Fusion), dengan cadangan TF-IDF lokal bila kunci embedding kosong atau API embedding gagal.
- **Pencarian dokumen dipercepat Rust.** Pemotongan teks (chunking 600 karakter, overlap 100) dan indeks TF-IDF juga tersedia sebagai modul Rust `vity_rag_rust` yang dipanggil dari Python lewat PyO3 (`backend/rust-rag/`). Rumus dan hasilnya sama persis dengan versi Python; backend tetap Python. Modul ini opsional: bila tidak terpasang, backend otomatis memakai versi Python. Mesin yang aktif terlihat di `GET /api/rag/status` pada `mode_pencarian` (`tfidf (lokal offline, rust)` atau `..., python)`). Pada korpus uji 5.000 potongan di mesin pengembang, pencarian Rust sekitar 230 kali lebih cepat daripada Python (0,02 ms berbanding 4,6–4,9 ms per pertanyaan).
- **Konektor Google Kalender, Drive, dan Gmail** (baca saja untuk Drive dan Gmail) tersedia di kode dan memerlukan pengaturan Google Cloud sendiri (lihat bagian variabel lingkungan). Konektor baru aktif setelah pengguna menghubungkan akunnya lewat halaman Pengaturan → Konektor.
- **Tampilan "planet pikiran"** — tema gelap obsidian kehijauan dengan aksen kuning kapur dan tembaga, dari halaman pembuka, login, sampai layar chat di dalam aplikasi. Render markdown aman, auto-scroll mengikuti pesan terbaru, tombol kembali ke bawah saat membaca riwayat lama, dan tombol Bersihkan chat di bar atas.
- **Riwayat chat tersimpan** di database dan login tanpa kata sandi memakai kode OTP lewat email, lengkap dengan batas percobaan login. Sesi login berakhir bila backend di-restart, jadi pengguna perlu masuk lagi setelah restart.

## Teknologi

| Lapisan   | Teknologi                                            |
|-----------|------------------------------------------------------|
| Frontend  | React + Vite + Tailwind CSS                          |
| Backend   | Python 3.12 + FastAPI                                |
| Akselerasi| Rust + PyO3 + maturin (opsional, untuk RAG)          |
| Database  | SQLite (tanpa Docker) atau PostgreSQL + pgvector     |
| LLM       | API kompatibel OpenAI (diatur lewat `.env`)          |
| Pencarian | Tavily (web), TF-IDF + embedding Gemini (dokumen)    |
| Integrasi | Google Calendar, Drive, dan Gmail API + OAuth 2.0    |

### Penyedia LLM yang dipakai saat ini

Backend berbicara ke penyedia LLM mana pun yang kompatibel dengan API OpenAI; penyedia dan model diatur lewat `backend/.env`, bukan di kode. Konfigurasi yang dipakai tim saat ini adalah **NexRouter** dengan model `deepseek-v4.1-flash`:

```
LLM_BASE_URL=https://api.nexrouter.ai/v1
LLM_MODEL=deepseek-v4.1-flash
LLM_API_KEY=<kunci sendiri, jangan dibagikan>
```

Pilihan lain tetap didukung kode yang sama, misalnya OpenRouter (termasuk daftar model cadangan dipisah koma, maksimal 3 model, khusus OpenRouter) atau model lokal lewat LM Studio di `http://localhost:1234/v1`. Untuk penyedia selain OpenRouter, yang dipakai hanya model pertama pada `LLM_MODEL`. Contoh bawaan di `backend/.env.example` masih memakai OpenRouter; sesuaikan tiga variabel di atas dengan penyedia yang dipilih. Bila `LLM_API_KEY` kosong, chat berjalan dalam mode stub (jawaban contoh, tanpa biaya API).

## Cara menjalankan (manual, tanpa Docker)

Cara ini adalah cara utama yang dipakai tim, termasuk di laptop Windows yang tidak memiliki Docker. Perintah di bawah ditulis untuk Windows PowerShell.

### Syarat

- Git
- Python **3.12**. Versi 3.13 ke atas belum bisa dipakai karena paket `rapidocr-onnxruntime` mensyaratkan Python di bawah 3.13. Python 3.12 dapat dipasang berdampingan dengan versi lain.
- Node.js (beserta npm)
- Opsional, hanya untuk modul RAG Rust: Rust (lewat rustup) dan maturin.

### Langkah

1. Clone repositori ini:

   ```powershell
   git clone https://github.com/Rain-dev-187/smart-virtual-assistant-llm.git
   cd smart-virtual-assistant-llm
   ```

2. Buat berkas `backend/.env` dari contohnya, lalu isi kuncinya sendiri:

   ```powershell
   Copy-Item backend\.env.example backend\.env
   ```

   Variabel yang diatur di `backend/.env` antara lain `DATABASE_URL`, `SECRET_KEY`, `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL`, `GEMINI_API_KEY`, `SEARCH_API_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `FRONTEND_URL`, dan variabel `SMTP_*` untuk pengiriman kode OTP. Variabel yang dikosongkan berarti fitur terkait belum aktif, dan aplikasi akan menyatakannya secara jujur. Untuk cara manual tanpa Docker, isi `DATABASE_URL=sqlite:///./vity.db`.

   Berkas `.env` asli jangan di-commit dan kuncinya jangan dibagikan lewat chat; setiap anggota tim mengisi kuncinya sendiri di laptopnya.

3. Jalankan backend. Buka jendela PowerShell pertama, lalu:

   ```powershell
   cd backend
   py -3.12 -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   uvicorn app.main:app --reload --port 8000
   ```

   Backend berjalan di http://localhost:8000. Dokumentasi API ada di http://localhost:8000/docs dan cek kesehatan API di http://localhost:8000/api/health.

4. Opsional: pasang modul RAG Rust supaya pencarian dokumen lebih cepat. Dengan venv backend yang sama masih aktif dan Rust sudah terpasang:

   ```powershell
   pip install maturin
   cd rust-rag
   maturin develop --release
   cd ..
   ```

   Lalu restart backend. Tanpa langkah ini VITY tetap berjalan penuh memakai versi Python. Ulangi `maturin develop --release` setiap kode Rust berubah atau Python di-upgrade. Panduan lengkapnya ada di `backend/rust-rag/README.md`.

5. Jalankan frontend. Buka jendela PowerShell kedua, lalu:

   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

   Buka http://localhost:5173 di browser. Frontend meneruskan permintaan `/api` ke backend di port 8000, jadi backend pada langkah 3 harus tetap berjalan.

   Bila npm terblokir kebijakan eksekusi PowerShell, jalankan sekali perintah berikut, lalu ulangi `npm install`:

   ```powershell
   Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
   ```

### Catatan

- Perubahan isi `backend/.env` baru terbaca setelah backend di-restart. Opsi `--reload` pada uvicorn tidak memuat ulang berkas `.env`. Restart backend juga mengakhiri sesi login yang sedang berjalan.
- Untuk menghentikan backend atau frontend, tekan `Ctrl+C` pada jendela PowerShell masing-masing.
- Konektor Google memerlukan project Google Cloud sendiri: aktifkan Calendar API, Drive API, dan Gmail API pada project yang sama, buat kredensial OAuth 2.0 jenis aplikasi web, dan daftarkan redirect URI `http://localhost:8000/api/calendar/callback`. Bila aplikasi OAuth masih berstatus pengujian, akun yang dipakai login harus ditambahkan sebagai pengguna uji (test user) terlebih dahulu.
- Bila `API_KEY` di `backend/.env` kosong, autentikasi header `X-API-Key` mati (mode dev). Isi `API_KEY` bila backend dibuka ke jaringan selain laptop sendiri.

## Pengujian

Pengujian backend memakai pytest dengan laporan cakupan kode (pytest-cov). Dengan venv backend aktif:

```powershell
cd backend
python -m pytest --cov=app --cov-report=term-missing
```

## Cara alternatif (Docker)

Bagi yang memiliki Docker Desktop, VITY juga dapat dijalankan dengan Docker Compose dari akar repositori:

```
docker compose up --build
```

Lalu buka http://localhost:5173. Untuk berhenti:

```
docker compose down
```

## Struktur proyek

```
smart-virtual-assistant-llm/
├── frontend/            # React + Vite + Tailwind
├── backend/
│   ├── app/
│   │   ├── main.py      # Titik masuk FastAPI
│   │   ├── core/        # Konfigurasi
│   │   ├── api/routes/  # Endpoint REST
│   │   ├── services/    # Logika LLM, RAG, pencarian web, Google
│   │   ├── models/      # Model database
│   │   └── db/          # Koneksi database
│   ├── rust-rag/        # Modul Rust opsional (PyO3) untuk RAG
│   ├── tests/           # Pengujian backend (pytest + pytest-cov)
│   ├── requirements.txt # Dependensi Python
│   └── .env.example     # Contoh variabel lingkungan backend
├── rag/                 # Dokumen yang diindeks RAG
└── docker-compose.yml   # Cara alternatif: db + backend + frontend
```

## Status

VITY dikembangkan bertahap per sprint untuk keperluan penelitian dan demo UAS semester 5 (Februari 2027). Backend dan frontend berjalan lokal; belum ada target deploy. Fitur yang memerlukan kunci API atau pengaturan Google Cloud hanya aktif setelah anggota tim mengisinya sendiri di `backend/.env`.
