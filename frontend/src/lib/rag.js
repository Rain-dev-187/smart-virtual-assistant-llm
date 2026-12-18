/* Klien RAG (tanya isi dokumen) — menyambungkan layar chat ke endpoint
   backend /api/rag/* (issue #25).
   - API_URL default relatif (same origin); Vite memproxy /api ke backend
     di localhost:8000. Override lewat VITE_API_URL bila backend di alamat lain.
   - Header X-API-Key hanya dikirim bila VITE_API_KEY diisi — pola yang sama
     dengan lib/share.js dan ChatScreen (backend mengaktifkan auth hanya
     bila API_KEY di .env backend terisi). */

const API_URL = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");
const API_KEY = import.meta.env.VITE_API_KEY || "";

// Header dasar untuk semua panggilan RAG; Content-Type diatur pemanggil
// (JSON untuk query, dibiarkan kosong untuk unggah multipart agar browser
// mengisi boundary-nya sendiri).
function headersDasar() {
  const h = {};
  if (API_KEY) h["X-API-Key"] = API_KEY;
  return h;
}

// Membaca respons JSON dan mengubah kegagalan HTTP menjadi Error berisi
// pesan backend (detail), supaya UI bisa menampilkan sebab yang jelas
// (mis. "File terlalu besar (maks 20 MB).").
async function bacaRespons(res, pesanGagal) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) {
      throw new Error("API key ditolak backend (401). Cek VITE_API_KEY di .env frontend, lalu refresh halaman.");
    }
    throw new Error(data.detail || `${pesanGagal} (${res.status}).`);
  }
  return data;
}

// GET /api/rag/status — daftar dokumen termuat, jumlah potongan, dan mode
// pencarian. Dipakai chip "Tanya dokumen" untuk menampilkan jumlah dokumen.
export async function ambilStatusDokumen() {
  const res = await fetch(`${API_URL}/api/rag/status`, { headers: headersDasar() });
  return bacaRespons(res, "Gagal mengambil status dokumen");
}

// POST /api/rag/upload — unggah satu dokumen .txt/.md/.pdf/.docx (maks 20 MB).
// Backend mengindeks ulang (PDF hasil pindai di-OCR, bisa puluhan detik),
// jadi pemanggil wajib menampilkan indikator memproses selama menunggu.
// Kembalikan status indeks terbaru (dokumen, jumlah_potongan, ...).
export async function unggahDokumen(file) {
  const form = new FormData();
  form.append("file", file, file.name);
  const res = await fetch(`${API_URL}/api/rag/upload`, {
    method: "POST",
    headers: headersDasar(),
    body: form,
  });
  return bacaRespons(res, "Gagal mengunggah dokumen");
}

// POST /api/rag/query — tanya isi dokumen. Kembalikan { jawaban, mode,
// mode_pencarian, sumber: [{ sumber, skor, teks }] } agar UI bisa
// menampilkan jawaban beserta sumbernya.
export async function tanyaDokumen(pertanyaan, topK = 5) {
  const res = await fetch(`${API_URL}/api/rag/query`, {
    method: "POST",
    headers: { ...headersDasar(), "Content-Type": "application/json" },
    body: JSON.stringify({ pertanyaan, top_k: topK }),
  });
  return bacaRespons(res, "Gagal bertanya ke dokumen");
}
