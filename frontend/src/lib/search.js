/* Klien pencarian web (Tavily) — menyambungkan layar chat ke endpoint
   backend /api/search/query (issue #38).
   - Kunci Tavily hanya ada di backend (SEARCH_API_KEY di backend/.env);
     frontend tidak pernah melihat atau mengirimnya.
   - API_URL default relatif (same origin); Vite memproxy /api ke backend
     di localhost:8000. Override lewat VITE_API_URL bila backend di alamat lain.
   - Header X-API-Key hanya dikirim bila VITE_API_KEY diisi — pola yang sama
     dengan lib/rag.js (backend mengaktifkan auth hanya bila API_KEY di
     .env backend terisi). */

const API_URL = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");
const API_KEY = import.meta.env.VITE_API_KEY || "";

// Header dasar untuk panggilan pencarian web; Content-Type ditambahkan
// pemanggil karena badannya JSON.
function headersDasar() {
  const h = {};
  if (API_KEY) h["X-API-Key"] = API_KEY;
  return h;
}

// Membaca respons JSON dan mengubah kegagalan HTTP menjadi Error berisi
// pesan backend (detail), supaya UI bisa menampilkan sebab yang jelas.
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

// POST /api/search/query — tanya ke web. Kembalikan { answer, mode,
// sources: [{ title, url, content, score }] } agar UI bisa menampilkan
// jawaban beserta sumbernya. Mode "search-not-active" berarti
// SEARCH_API_KEY di backend/.env belum diisi.
export async function cariWeb(pertanyaan) {
  const res = await fetch(`${API_URL}/api/search/query`, {
    method: "POST",
    headers: { ...headersDasar(), "Content-Type": "application/json" },
    body: JSON.stringify({ question: pertanyaan }),
  });
  return bacaRespons(res, "Gagal mencari di web");
}

// True hanya untuk alamat http/https — tautan sumber web dengan skema
// lain (mis. javascript:) tidak boleh dirender sebagai tautan.
export function urlWebAman(url) {
  return typeof url === "string" && /^https?:\/\//i.test(url);
}
