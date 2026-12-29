/* Penjaga sesi berbasis backend.
   Sesi login hanya hidup selama proses backend yang sama menyala.
   Frontend memeriksa endpoint kesehatan backend secara berkala dan
   membandingkan identitas prosesnya (boot_id); bila backend mati
   atau menyala ulang dengan identitas baru, sesi dihapus dan
   pengguna kembali ke landing page. */

const API_URL = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");
const KUNCI_BOOT = "vity_backend_boot";

// Memeriksa backend dan mengembalikan identitas prosesnya.
// Mengembalikan null bila backend tidak terjangkau.
export async function identitasBackend() {
  try {
    const res = await fetch(`${API_URL}/api/health`, { cache: "no-store" });
    if (!res.ok) return null;
    const data = await res.json().catch(() => ({}));
    return data.boot_id || null;
  } catch {
    return null;
  }
}

// Membaca identitas proses backend yang tercatat saat sesi dimulai.
// Mengembalikan string kosong bila belum ada catatan.
export function bootTercatat() {
  try {
    return localStorage.getItem(KUNCI_BOOT) || "";
  } catch {
    return "";
  }
}

// Mencatat identitas proses backend untuk sesi yang sedang berjalan.
export function catatBoot(bootId) {
  try {
    localStorage.setItem(KUNCI_BOOT, bootId);
  } catch {
    /* penyimpanan tidak tersedia: sesi hanya hidup selama tab ini */
  }
}

// Menghapus tanda sesi login dan catatan identitas backend.
// Dipakai saat backend mati atau menyala ulang supaya kunjungan
// berikutnya mulai dari landing page, bukan langsung masuk chat.
export function hapusSesiLogin() {
  try {
    localStorage.removeItem("vity_authed");
    sessionStorage.removeItem("vity_authed");
    localStorage.removeItem(KUNCI_BOOT);
  } catch {
    /* penyimpanan tidak tersedia: tidak ada yang perlu dihapus */
  }
}
