/* Klien integrasi Google Calendar — menyambungkan panel Konektor ke
   endpoint backend /api/calendar/*.
   - Kredensial OAuth Google hanya ada di backend (GOOGLE_CLIENT_ID /
     GOOGLE_CLIENT_SECRET di backend/.env); frontend tidak pernah
     melihatnya. Frontend hanya meminta URL login, lalu browser
     diarahkan ke halaman persetujuan Google.
   - API_URL default relatif (same origin); Vite memproxy /api ke backend
     di localhost:8000. Override lewat VITE_API_URL bila backend di alamat
     lain. Pola yang sama dengan lib/search.js dan lib/rag.js. */

const API_URL = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");
const API_KEY = import.meta.env.VITE_API_KEY || "";

// Header dasar; X-API-Key hanya dikirim bila VITE_API_KEY diisi, karena
// backend mengaktifkan auth hanya bila API_KEY di .env backend terisi.
function headersDasar() {
  const h = {};
  if (API_KEY) h["X-API-Key"] = API_KEY;
  return h;
}

// Membaca respons JSON dan mengubah kegagalan HTTP menjadi Error berisi
// pesan backend (detail), supaya UI menampilkan sebab yang jujur.
async function bacaRespons(res, pesanGagal) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || `${pesanGagal} (${res.status}).`);
  }
  return data;
}

// GET /api/calendar/status — status asli dari backend:
// { configured, connected, email }. configured=false berarti kredensial
// OAuth Google belum diisi di .env backend (koneksi belum bisa dimulai).
export async function statusKalender(email) {
  const query = email ? `?email=${encodeURIComponent(email)}` : "";
  const res = await fetch(`${API_URL}/api/calendar/status${query}`, {
    headers: headersDasar(),
  });
  return bacaRespons(res, "Gagal memeriksa status kalender");
}

// GET /api/calendar/auth-url — URL halaman persetujuan Google untuk email
// ini. Pemanggil mengarahkan browser ke URL tersebut; setelah pengguna
// menyetujui, Google kembali ke backend lalu backend mengarahkan browser
// balik ke frontend dengan ?konektor=kalender&status=terhubung|gagal.
export async function urlHubungkanKalender(email) {
  const res = await fetch(
    `${API_URL}/api/calendar/auth-url?email=${encodeURIComponent(email)}`,
    { headers: headersDasar() }
  );
  const data = await bacaRespons(res, "Gagal memulai koneksi kalender");
  return data.url;
}

// DELETE /api/calendar/credential — putuskan koneksi: backend menghapus
// refresh_token tersimpan milik email ini.
export async function putuskanKalender(email) {
  const res = await fetch(
    `${API_URL}/api/calendar/credential?email=${encodeURIComponent(email)}`,
    { method: "DELETE", headers: headersDasar() }
  );
  return bacaRespons(res, "Gagal memutuskan koneksi kalender");
}
