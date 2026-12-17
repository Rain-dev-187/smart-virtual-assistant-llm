/* Klien integrasi Google Drive dan Gmail — menyambungkan panel
   Konektor ke endpoint backend /api/drive/* dan /api/gmail/*.
   Pola yang sama dengan lib/kalender.js: kredensial OAuth Google hanya
   ada di backend, frontend hanya meminta URL login lalu browser
   diarahkan ke halaman persetujuan Google. Setelah pengguna menyetujui,
   Google kembali ke callback bersama backend, lalu backend mengarahkan
   browser balik ke frontend dengan
   ?konektor=drive|gmail&status=terhubung|gagal. */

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

// GET /api/<layanan>/status — status asli dari backend:
// { configured, connected, email }.
async function statusLayanan(layanan, email) {
  const query = email ? `?email=${encodeURIComponent(email)}` : "";
  const res = await fetch(`${API_URL}/api/${layanan}/status${query}`, {
    headers: headersDasar(),
  });
  return bacaRespons(res, `Gagal memeriksa status ${layanan}`);
}

// GET /api/<layanan>/auth-url — URL halaman persetujuan Google.
async function urlHubungkanLayanan(layanan, email) {
  const res = await fetch(
    `${API_URL}/api/${layanan}/auth-url?email=${encodeURIComponent(email)}`,
    { headers: headersDasar() }
  );
  const data = await bacaRespons(res, `Gagal memulai koneksi ${layanan}`);
  return data.url;
}

// DELETE /api/<layanan>/credential — putuskan koneksi layanan ini.
async function putuskanLayanan(layanan, email) {
  const res = await fetch(
    `${API_URL}/api/${layanan}/credential?email=${encodeURIComponent(email)}`,
    { method: "DELETE", headers: headersDasar() }
  );
  return bacaRespons(res, `Gagal memutuskan koneksi ${layanan}`);
}

// Status asli Google Drive dari backend.
export function statusDrive(email) {
  return statusLayanan("drive", email);
}

// URL persetujuan Google untuk menghubungkan Drive.
export function urlHubungkanDrive(email) {
  return urlHubungkanLayanan("drive", email);
}

// Putuskan koneksi Google Drive di backend.
export function putuskanDrive(email) {
  return putuskanLayanan("drive", email);
}

// Status asli Gmail dari backend.
export function statusGmail(email) {
  return statusLayanan("gmail", email);
}

// URL persetujuan Google untuk menghubungkan Gmail.
export function urlHubungkanGmail(email) {
  return urlHubungkanLayanan("gmail", email);
}

// Putuskan koneksi Gmail di backend.
export function putuskanGmail(email) {
  return putuskanLayanan("gmail", email);
}
