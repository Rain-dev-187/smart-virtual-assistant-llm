/* Penjaga sesi berbasis backend.
   Sesi login hanya hidup selama backend VITY menyala. Frontend
   memeriksa endpoint kesehatan backend secara berkala; bila backend
   mati, sesi dihapus dan pengguna kembali ke landing page. */

const API_URL = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");

// Memeriksa apakah backend menjawab endpoint /api/health.
// Mengembalikan true bila backend hidup, false bila tidak terjangkau.
export async function backendHidup() {
  try {
    const res = await fetch(`${API_URL}/api/health`, { cache: "no-store" });
    return res.ok;
  } catch {
    return false;
  }
}

// Menghapus tanda sesi login dari penyimpanan peramban.
// Dipakai saat backend mati supaya kunjungan berikutnya mulai dari
// landing page, bukan langsung masuk halaman chat.
export function hapusSesiLogin() {
  try {
    localStorage.removeItem("vity_authed");
    sessionStorage.removeItem("vity_authed");
  } catch {
    /* penyimpanan tidak tersedia: tidak ada yang perlu dihapus */
  }
}
