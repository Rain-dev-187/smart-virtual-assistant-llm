# VITY — Smart Virtual Assistant (LLM)

Aplikasi web asisten virtual cerdas berbasis *Large Language Model* (LLM) untuk otomatisasi tugas produktivitas: manajemen tugas, penjadwalan dan pengingat, perangkuman teks, penyusunan draf pesan, dan tanya jawab dokumen (RAG).

Penelitian: Program Studi Sistem Informasi, Universitas Kebangsaan Republik Indonesia (2026).

## Fitur

- **Chat dengan mode otomatis.** VITY memutuskan sendiri apakah pertanyaan dijawab langsung, dicarikan ke internet, atau dijawab dari dokumen yang diunggah. Pengguna tidak wajib menekan chip "Cari web" atau "Tanya dokumen" lebih dulu; kedua chip tetap tersedia sebagai pilihan manual.
- **Pencarian web** memakai Tavily, jawaban disertai sumbernya.
- **Tanya dokumen (RAG hybrid).** Unggah dokumen `.pdf`, `.txt`, `.md`, atau `.docx`, lalu tanyakan isinya. PDF hasil pindaian dibaca dengan OCR. Pencarian menggabungkan TF-IDF dan embedding semantik, dengan cadangan TF-IDF lokal bila kunci embedding kosong.
- **Konektor Google Kalender, Drive, dan Gmail** (baca saja untuk Drive dan Gmail) tersedia di kode dan memerlukan pengaturan Google Cloud sendiri (lihat bagian variabel lingkungan). Konektor baru aktif setelah pengguna menghubungkan akunnya lewat halaman Pengaturan → Konektor.
- **Tampilan chat** dengan render markdown, auto-scroll mengikuti pesan terbaru, dan tombol kembali ke bawah saat membaca riwayat lama.
- **Riwayat chat tersimpan** dan login dengan kode OTP lewat email.

## Teknologi

| Lapisan   | Teknologi                                            |
|-----------|------------------------------------------------------|
| Frontend  | React + Vite + Tailwind CSS                          |
| Backend   | Python 3.12 + FastAPI                                |
| Database  | SQLite (tanpa Docker) atau PostgreSQL + pgvector     |
| LLM       | API kompatibel OpenAI (diatur lewat `.env`)          |
| Pencarian | Tavily (web), TF-IDF + embedding Gemini (dokumen)    |
| Integrasi | Google Calendar, Drive, dan Gmail API + OAuth 2.0    |

## Cara menjalankan (manual, tanpa Docker)

Cara ini adalah cara utama yang dipakai tim, termasuk di laptop Windows yang tidak memiliki Docker. Perintah di bawah ditulis untuk Windows PowerShell.

### Syarat

- Git
- Python **3.12**. Versi 3.13 ke atas belum bisa dipakai karena paket `rapidocr-onnxruntime` mensyaratkan Python di bawah 3.13. Python 3.12 dapat dipasang berdampingan dengan versi lain.
- Node.js (beserta npm)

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

4. Jalankan frontend. Buka jendela PowerShell kedua, lalu:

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

- Perubahan isi `backend/.env` baru terbaca setelah backend di-restart. Opsi `--reload` pada uvicorn tidak memuat ulang berkas `.env`.
- Untuk menghentikan backend atau frontend, tekan `Ctrl+C` pada jendela PowerShell masing-masing.
- Konektor Google memerlukan project Google Cloud sendiri: aktifkan Calendar API, Drive API, dan Gmail API pada project yang sama, buat kredensial OAuth 2.0 jenis aplikasi web, dan daftarkan redirect URI `http://localhost:8000/api/calendar/callback`. Bila aplikasi OAuth masih berstatus pengujian, akun yang dipakai login harus ditambahkan sebagai pengguna uji (test user) terlebih dahulu.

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
│   ├── tests/           # Pengujian backend (pytest)
│   ├── requirements.txt # Dependensi Python
│   └── .env.example     # Contoh variabel lingkungan backend
├── rag/                 # Dokumen yang diindeks RAG
└── docker-compose.yml   # Cara alternatif: db + backend + frontend
```

## Status

VITY dikembangkan bertahap per sprint untuk keperluan penelitian dan demo UAS. Backend dan frontend berjalan lokal; belum ada target deploy. Fitur yang memerlukan kunci API atau pengaturan Google Cloud hanya aktif setelah anggota tim mengisinya sendiri di `backend/.env`.
