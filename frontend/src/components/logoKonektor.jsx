import React, { useId } from "react";

/* Logo merek asli tiap konektor sebagai SVG inline.
   Logo digambar dari bentuk dan warna resmi mereknya (gaya brand
   mark / simple-icons), bukan hotlink gambar dari internet dan
   bukan berkas biner baru, jadi tetap tampil tanpa jaringan dan
   tajam di tema gelap planet pikiran. Semua logo memakai kanvas
   24x24 yang sama agar ukurannya seragam di daftar konektor. */

// Gmail: huruf M amplop empat warna resmi Google.
function LogoGmail() {
  return (
    <svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true">
      {/* Kaki kiri biru. */}
      <polygon points="2,5 5.5,5 5.5,19 2,19" fill="#4285F4" />
      {/* Diagonal kiri merah menuju tengah. */}
      <polygon points="5.5,5 12,11 12,16 5.5,10.5" fill="#EA4335" />
      {/* Diagonal kanan kuning dari tengah. */}
      <polygon points="18.5,5 12,11 12,16 18.5,10.5" fill="#FBBC04" />
      {/* Kaki kanan hijau. */}
      <polygon points="18.5,5 22,5 22,19 18.5,19" fill="#34A853" />
    </svg>
  );
}

// Instagram: kotak gradasi resmi dengan lingkaran kamera putih.
function LogoInstagram() {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true">
      <defs>
        <linearGradient id={`ig-${id}`} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" stopColor="#FEDA75" />
          <stop offset="35%" stopColor="#FA7E1E" />
          <stop offset="60%" stopColor="#D62976" />
          <stop offset="85%" stopColor="#962FBF" />
          <stop offset="100%" stopColor="#4F5BD5" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="20" height="20" rx="5.5" fill={`url(#ig-${id})`} />
      <circle cx="12" cy="12" r="4.4" fill="none" stroke="#fff" strokeWidth="1.8" />
      <circle cx="17.4" cy="6.6" r="1.35" fill="#fff" />
    </svg>
  );
}

// Withings: gelombang huruf W biru khas mereknya.
function LogoWithings() {
  return (
    <svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true">
      <path
        d="M2.5 6.5 6 17.5 9.5 9l2.5 8.5L15.5 9 19 17.5l2.5-11"
        fill="none"
        stroke="#00A9CE"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// Google Kalender: lembar kalender berkepala biru dengan angka 31.
function LogoKalender() {
  return (
    <svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true">
      <rect x="3" y="4.5" width="18" height="16.5" rx="2.5" fill="#fff" stroke="#DADCE0" />
      <path d="M3 7a2.5 2.5 0 0 1 2.5-2.5h13A2.5 2.5 0 0 1 21 7v2.5H3z" fill="#4285F4" />
      <rect x="7" y="2.5" width="1.9" height="4.2" rx="0.95" fill="#EA4335" />
      <rect x="15.1" y="2.5" width="1.9" height="4.2" rx="0.95" fill="#34A853" />
      <text x="12" y="18.6" textAnchor="middle" fontSize="8.6" fontWeight="700" fill="#1A73E8">
        31
      </text>
    </svg>
  );
}

// Google Drive: segitiga tiga warna resmi (hijau, kuning, biru).
function LogoDrive() {
  return (
    <svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true">
      {/* Sisi kiri hijau. */}
      <polygon points="8.8,3 12,3 5.8,17.5 2.6,17.5" fill="#34A853" />
      {/* Sisi kanan kuning. */}
      <polygon points="12,3 15.2,3 21.4,17.5 18.2,17.5" fill="#FBBC04" />
      {/* Alas biru. */}
      <polygon points="2.6,17.5 21.4,17.5 19.6,20.7 4.4,20.7" fill="#4285F4" />
    </svg>
  );
}

// Plaid: pola kotak anyaman putih di atas latar gelap mereknya.
function LogoPlaid() {
  return (
    <svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true" fill="#fff">
      <rect x="4" y="4" width="6.5" height="6.5" rx="1" />
      <rect x="13.5" y="4" width="6.5" height="6.5" rx="1" opacity="0.55" />
      <rect x="4" y="13.5" width="6.5" height="6.5" rx="1" opacity="0.55" />
      <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1" />
    </svg>
  );
}

// Dokumen Google (Sheets/Dokumen): lembar terlipat sudutnya.
// Warna dan isi tengahnya membedakan kedua merek.
function LogoDokumenGoogle({ warna, warnaLipatan, children }) {
  return (
    <svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true">
      <path d="M6 2.5h7.5L19 8v13.5H6z" fill={warna} />
      <polygon points="13.5,2.5 19,8 13.5,8" fill={warnaLipatan} />
      {children}
    </svg>
  );
}

// Google Sheets: dokumen hijau dengan tabel putih.
function LogoSheets() {
  return (
    <LogoDokumenGoogle warna="#34A853" warnaLipatan="#188038">
      <g stroke="#fff" strokeWidth="1.5" fill="none">
        <rect x="8.6" y="11" width="6.8" height="7" />
        <path d="M8.6 13.35h6.8M8.6 15.65h6.8M12 11v7" />
      </g>
    </LogoDokumenGoogle>
  );
}

// Google Dokumen: dokumen biru dengan baris teks putih.
function LogoDokumen() {
  return (
    <LogoDokumenGoogle warna="#4285F4" warnaLipatan="#185ABC">
      <g stroke="#fff" strokeWidth="1.7" strokeLinecap="round">
        <path d="M8.8 12h6.4M8.8 15h6.4M8.8 18h4.2" />
      </g>
    </LogoDokumenGoogle>
  );
}

// Facebook: huruf f putih resmi di atas biru mereknya.
function LogoFacebook() {
  return (
    <svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true">
      <path
        fill="#fff"
        d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"
      />
    </svg>
  );
}

// Messenger: gelembung gradasi biru-ungu-merah muda dengan petir putih.
function LogoMessenger() {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true">
      <defs>
        <linearGradient id={`msg-${id}`} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" stopColor="#0099FF" />
          <stop offset="55%" stopColor="#A033FF" />
          <stop offset="100%" stopColor="#FF5280" />
        </linearGradient>
      </defs>
      <path
        d="M12 2.5c5.2 0 9.5 3.9 9.5 8.8S17.2 20 12 20c-1 0-2-.14-2.9-.4L5 21.5l.9-3.6C3.9 16.2 2.5 13.9 2.5 11.3 2.5 6.4 6.8 2.5 12 2.5z"
        fill={`url(#msg-${id})`}
      />
      <polygon points="13.4,5.8 8.4,12.6 11.3,12.6 10.4,17.2 15.6,10.2 12.6,10.2" fill="#fff" />
    </svg>
  );
}

// Threads: tanda @ putih di atas hitam, ciri logo Threads.
function LogoThreads() {
  return (
    <svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true">
      <text x="12" y="18.2" textAnchor="middle" fontSize="19" fontWeight="600" fill="#fff">
        @
      </text>
    </svg>
  );
}

// Spotify: lingkaran hijau dengan tiga lengkung suara hitam.
function LogoSpotify() {
  return (
    <svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="#1DB954" />
      <g fill="none" stroke="#000" strokeLinecap="round">
        <path d="M6.3 9.4c3.8-1.2 7.8-1 11.3.7" strokeWidth="1.9" />
        <path d="M6.9 12.6c3.2-.9 6.5-.7 9.4.7" strokeWidth="1.7" />
        <path d="M7.5 15.6c2.6-.7 5.2-.5 7.5.6" strokeWidth="1.5" />
      </g>
    </svg>
  );
}

// Peloton: huruf P merah miring di atas hitam.
function LogoPeloton() {
  return (
    <svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true">
      <text
        x="12"
        y="18.6"
        textAnchor="middle"
        fontSize="19"
        fontWeight="800"
        fontStyle="italic"
        fill="#FF3348"
      >
        P
      </text>
    </svg>
  );
}

// Function Health: lingkaran terbuka oranye kecokelatan dengan titik.
function LogoFunctionHealth() {
  return (
    <svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true">
      <path
        d="M20.5 12a8.5 8.5 0 1 1-2.5-6"
        fill="none"
        stroke="#B06A2A"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <circle cx="18.6" cy="4.6" r="2.1" fill="#E8833A" />
    </svg>
  );
}

// HealthEx: petir putih di atas oranye mereknya.
function LogoHealthEx() {
  return (
    <svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true">
      <polygon points="13.5,2.5 5.5,13.5 10.8,13.5 9.5,21.5 18.5,10 13,10" fill="#fff" />
    </svg>
  );
}

// GitHub: Octocat resmi (jalur brand mark GitHub).
function LogoGitHub() {
  return (
    <svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true">
      <path
        fill="#181717"
        d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"
      />
    </svg>
  );
}

// Canva: huruf C putih miring khas tulisan tangan Canva.
function LogoCanva() {
  return (
    <svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true">
      <text
        x="12"
        y="18.4"
        textAnchor="middle"
        fontSize="19"
        fontWeight="700"
        fontStyle="italic"
        fontFamily="Georgia, 'Times New Roman', serif"
        fill="#fff"
      >
        C
      </text>
    </svg>
  );
}

// Dropbox: kotak terbuka biru resmi.
function LogoDropbox() {
  return (
    <svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true" fill="#0061FF">
      <polygon points="7.2,3.5 12,6.6 7.2,9.7 2.4,6.6" />
      <polygon points="16.8,3.5 21.6,6.6 16.8,9.7 12,6.6" />
      <polygon points="2.4,12.4 7.2,9.3 12,12.4 7.2,15.5" />
      <polygon points="21.6,12.4 16.8,9.3 12,12.4 16.8,15.5" />
      <polygon points="7.6,17.2 12,20 16.4,17.2 16.4,20.5 7.6,20.5" />
    </svg>
  );
}

// Zoom: kamera video putih di atas biru mereknya.
function LogoZoom() {
  return (
    <svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true" fill="#fff">
      <rect x="2" y="7" width="13" height="10" rx="3" />
      <polygon points="15,10.6 22,7.2 22,16.8 15,13.4" />
    </svg>
  );
}

// Peta nama konektor ke komponen logonya.
const LOGO_PER_NAMA = {
  Gmail: LogoGmail,
  Instagram: LogoInstagram,
  Withings: LogoWithings,
  "Google Kalender": LogoKalender,
  "Google Drive": LogoDrive,
  "Keuangan (Plaid)": LogoPlaid,
  "Google Sheets": LogoSheets,
  "Google Dokumen": LogoDokumen,
  Facebook: LogoFacebook,
  Messenger: LogoMessenger,
  Threads: LogoThreads,
  "Pesan Instagram": LogoInstagram,
  Spotify: LogoSpotify,
  Peloton: LogoPeloton,
  "Function Health": LogoFunctionHealth,
  HealthEx: LogoHealthEx,
  GitHub: LogoGitHub,
  Canva: LogoCanva,
  Dropbox: LogoDropbox,
  Zoom: LogoZoom,
};

// Logo satu konektor menurut namanya, dibungkus wadah persegi
// seragam (72% ubin) agar semua logo sejajar rapi di daftar.
// Nama yang tidak dikenal menampilkan huruf pertamanya.
export default function LogoKonektor({ nama }) {
  const Logo = LOGO_PER_NAMA[nama];
  if (!Logo) {
    return <span aria-hidden="true">{nama?.charAt(0) || "?"}</span>;
  }
  return (
    <span
      aria-hidden="true"
      style={{ width: "72%", height: "72%", display: "block", lineHeight: 0 }}
    >
      <Logo />
    </span>
  );
}
