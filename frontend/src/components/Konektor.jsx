import React, { useEffect, useState } from "react";
import { SheetHeader, SectionTitle, ServiceTile } from "./ui";
import LogoKonektor from "./logoKonektor";
import {
  putuskanKalender,
  statusKalender,
  urlHubungkanKalender,
} from "../lib/kalender";
import {
  putuskanDrive,
  putuskanGmail,
  statusDrive,
  statusGmail,
  urlHubungkanDrive,
  urlHubungkanGmail,
} from "../lib/google";

/* Panel Konektor.
   - Google Kalender, Google Drive, dan Gmail tersambung ke backend
     OAuth asli (/api/calendar/*, /api/drive/*, /api/gmail/*): tombol
     Connect membuka halaman persetujuan Google, dan status
     "Terhubung" dibaca dari backend, bukan state lokal.
   - Konektor lain belum punya integrasi, jadi ditandai "Segera hadir"
     dan tombolnya nonaktif — tidak berpura-pura terhubung. */

// Layanan Google yang sudah asli: fungsi backend + nama tampilnya.
// Kunci objek sama dengan nilai ?konektor= saat kembali dari Google.
const LAYANAN_ASLI = {
  kalender: {
    nama: "Google Kalender",
    status: statusKalender,
    urlHubungkan: urlHubungkanKalender,
    putuskan: putuskanKalender,
  },
  drive: {
    nama: "Google Drive",
    status: statusDrive,
    urlHubungkan: urlHubungkanDrive,
    putuskan: putuskanDrive,
  },
  gmail: {
    nama: "Gmail",
    status: statusGmail,
    urlHubungkan: urlHubungkanGmail,
    putuskan: putuskanGmail,
  },
};

// Nama baris/kartu di daftar yang merupakan layanan asli di atas.
const NAMA_KE_LAYANAN = {
  "Google Kalender": "kalender",
  "Google Drive": "drive",
  Gmail: "gmail",
};

// Kartu unggulan: latar ubin mengikuti warna mereknya, dan
// logonya logo merek asli dari logoKonektor.jsx.
const FEATURED = [
  { name: "Gmail", desc: "Anda bisa memberikan akses baca saja atau…", tile: "#fff" },
  { name: "Instagram", desc: "Ikuti kabar teman dan kreator yang Anda sukai", tile: "#fff" },
  { name: "Withings", desc: "Lacak berat badan, tekanan darah, wakt…", tile: "#fff" },
];

// Daftar konektor per bagian: latar ubin mengikuti warna mereknya
// (putih untuk logo berwarna, warna merek untuk logo putih), dan
// logonya logo merek asli dari logoKonektor.jsx.
const SECTIONS = [
  {
    title: "Productivity",
    items: [
      { name: "Google Kalender", icon: "#fff" },
      { name: "Google Drive", icon: "#fff" },
      { name: "Keuangan (Plaid)", icon: "#0b2b3c" },
      { name: "Google Sheets", icon: "#fff" },
      { name: "Google Dokumen", icon: "#fff" },
    ],
  },
  {
    title: "Social & Entertainment",
    items: [
      { name: "Facebook", icon: "#1877f2" },
      { name: "Messenger", icon: "#fff" },
      { name: "Threads", icon: "#000" },
      { name: "Pesan Instagram", icon: "#fff" },
      { name: "Spotify", icon: "#fff" },
    ],
  },
  {
    title: "Health & Fitness",
    items: [
      { name: "Peloton", icon: "#000" },
      { name: "Function Health", icon: "#f5e6d0" },
      { name: "HealthEx", icon: "#ff9f1c" },
    ],
  },
  {
    title: "Business",
    items: [
      { name: "GitHub", icon: "#fff" },
      { name: "Canva", icon: "linear-gradient(135deg,#00c4cc,#7d2ae8)" },
      { name: "Dropbox", icon: "#fff" },
      { name: "Zoom", icon: "#2d8cff" },
    ],
  },
];

// Email pemilik akun Google: yang pernah dipakai menghubungkan layanan
// Google, atau identitas login bila bentuknya email. Kosong bila belum
// diketahui (pengguna akan diminta mengisinya saat menekan Connect).
function emailAwal() {
  try {
    const tersimpan = localStorage.getItem("vity_calendar_email") || "";
    if (tersimpan.includes("@")) return tersimpan;
    const pengguna = localStorage.getItem("vity_user") || "";
    return pengguna.includes("@") ? pengguna : "";
  } catch {
    return "";
  }
}

export default function Konektor({ onBack, bare = false }) {
  const [tab, setTab] = useState("available");
  const [email, setEmail] = useState(emailAwal);
  // Status asli per layanan dari backend: null = masih memeriksa.
  const [statusPerLayanan, setStatusPerLayanan] = useState({
    kalender: null,
    drive: null,
    gmail: null,
  });
  const [pesan, setPesan] = useState("");
  // Layanan yang sedang meminta email (null = tidak ada).
  const [mintaEmailUntuk, setMintaEmailUntuk] = useState(null);
  // Layanan yang sedang sibuk menghubungkan/memutuskan (null = tidak ada).
  const [sibukUntuk, setSibukUntuk] = useState(null);
  // Bagian daftar yang dibuka penuh lewat "See all" (judul bagian).
  const [seksiTerbuka, setSeksiTerbuka] = useState({});

  // Memuat ulang status semua layanan asli dari backend untuk email ini.
  async function muatStatus(emailDipakai = email) {
    const hasil = {};
    for (const [kunci, layanan] of Object.entries(LAYANAN_ASLI)) {
      try {
        hasil[kunci] = await layanan.status(emailDipakai);
      } catch (e) {
        hasil[kunci] = { configured: false, connected: false };
        setPesan(e.message);
      }
    }
    setStatusPerLayanan(hasil);
  }

  // Saat panel dibuka: tampilkan hasil kembali dari Google (bila ada di
  // URL), bersihkan query-nya, lalu periksa status asli ke backend.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const konektor = params.get("konektor");
    if (konektor && LAYANAN_ASLI[konektor]) {
      if (params.get("status") === "terhubung") {
        setPesan(`${LAYANAN_ASLI[konektor].nama} berhasil terhubung.`);
      } else if (params.get("status") === "gagal") {
        setPesan(
          params.get("pesan") ||
            `Koneksi ${LAYANAN_ASLI[konektor].nama} gagal.`
        );
      }
      window.history.replaceState(null, "", window.location.pathname);
    }
    muatStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Tombol Connect satu layanan: minta URL persetujuan ke backend,
  // lalu arahkan browser ke halaman login Google.
  async function hubungkan(kunci) {
    const layanan = LAYANAN_ASLI[kunci];
    const emailBersih = email.trim();
    if (!emailBersih.includes("@")) {
      setMintaEmailUntuk(kunci);
      setPesan(
        `Isi email akun Google yang ${layanan.nama}-nya akan dihubungkan.`
      );
      return;
    }
    setSibukUntuk(kunci);
    setPesan("");
    try {
      const url = await layanan.urlHubungkan(emailBersih);
      try {
        localStorage.setItem("vity_calendar_email", emailBersih);
      } catch {}
      window.location.href = url;
    } catch (e) {
      setPesan(e.message);
      setSibukUntuk(null);
    }
  }

  // Tombol Putuskan satu layanan: hapus kredensial tersimpan di
  // backend, lalu perbarui status yang ditampilkan.
  async function putuskan(kunci) {
    const layanan = LAYANAN_ASLI[kunci];
    setSibukUntuk(kunci);
    setPesan("");
    try {
      await layanan.putuskan(email.trim());
      setPesan(`Koneksi ${layanan.nama} diputuskan.`);
      await muatStatus();
    } catch (e) {
      setPesan(e.message);
    } finally {
      setSibukUntuk(null);
    }
  }

  // Isi tombol satu layanan asli mengikuti status backend-nya.
  function tombolLayanan(kunci, kelasTeks = "text-[16px]") {
    const status = statusPerLayanan[kunci];
    if (status === null) {
      return <span className={`text-gray-400 ${kelasTeks}`}>Memeriksa…</span>;
    }
    if (!status.configured) {
      return <span className={`text-gray-400 ${kelasTeks}`}>Belum aktif</span>;
    }
    if (status.connected) {
      return <span className={`text-gray-400 ${kelasTeks}`}>Terhubung</span>;
    }
    return (
      <button
        onClick={() => hubungkan(kunci)}
        disabled={sibukUntuk !== null}
        className={`text-accent ${kelasTeks} disabled:opacity-50`}
      >
        {sibukUntuk === kunci ? "Membuka Google…" : "Connect"}
      </button>
    );
  }

  // Formulir email yang muncul di bawah layanan yang memintanya.
  function formulirEmail(kunci) {
    if (mintaEmailUntuk !== kunci) return null;
    return (
      <div className="px-3.5 pb-3.5 flex gap-2">
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email akun Google"
          className="flex-1 bg-card rounded-xl px-3 py-2 text-[15px] outline-none"
        />
        <button
          onClick={() => hubungkan(kunci)}
          disabled={sibukUntuk !== null}
          className="text-accent text-[15px] disabled:opacity-50"
        >
          Lanjut ke Google
        </button>
      </div>
    );
  }

  // Penjelasan jujur di bawah layanan asli yang belum diaktifkan.
  function catatanBelumAktif(kunci) {
    const status = statusPerLayanan[kunci];
    if (!status || status.configured) return null;
    return (
      <p className="px-3.5 pb-3.5 text-gray-400 text-[13px] leading-snug">
        Koneksi {LAYANAN_ASLI[kunci].nama} belum diaktifkan: kredensial
        Google belum diisi di backend.
      </p>
    );
  }

  // Layanan asli yang benar-benar terhubung, untuk tab Connected.
  const layananTerhubung = Object.keys(LAYANAN_ASLI).filter(
    (kunci) => statusPerLayanan[kunci]?.connected
  );

  return (
    <div>
      {!bare && <SheetHeader title="Konektor" onBack={onBack} />}

      {/* Tab */}
      <div className="mx-4 mt-1 bg-card2 rounded-full p-1.5 flex">
        {[
          ["available", "Available"],
          ["connected", "Connected"],
        ].map(([k, label]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`flex-1 py-2.5 rounded-full text-[16px] font-medium ${tab === k ? "bg-card text-white" : "text-gray-300"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Pesan hasil koneksi / kesalahan, apa adanya dari backend. */}
      {pesan && (
        <p className="mx-4 mt-3 text-gray-300 text-[14px] leading-snug">{pesan}</p>
      )}

      {tab === "connected" ? (
        <div className="px-5 mt-4 space-y-3">
          {layananTerhubung.length > 0 ? (
            layananTerhubung.map((kunci) => (
              <div
                key={kunci}
                className="bg-card2 rounded-2xl p-4 flex items-center justify-between"
              >
                <span className="flex items-center gap-3">
                  <ServiceTile bg="#fff" size={40}>
                    <LogoKonektor nama={LAYANAN_ASLI[kunci].nama} />
                  </ServiceTile>
                  <span className="text-[16px]">{LAYANAN_ASLI[kunci].nama}</span>
                </span>
                <button
                  onClick={() => putuskan(kunci)}
                  disabled={sibukUntuk !== null}
                  className="text-danger text-[15px] disabled:opacity-50"
                >
                  Putuskan
                </button>
              </div>
            ))
          ) : (
            <p className="text-gray-400 text-[15px]">Belum ada konektor yang terhubung.</p>
          )}
        </div>
      ) : (
        <div>
          <SectionTitle>Featured</SectionTitle>
          <div className="grid grid-cols-3 gap-3 px-4">
            {FEATURED.map((f) => {
              const kunci = NAMA_KE_LAYANAN[f.name];
              return (
                <div key={f.name} className="bg-card2 rounded-3xl p-3 flex flex-col">
                  <ServiceTile bg={f.tile}><LogoKonektor nama={f.name} /></ServiceTile>
                  <div className="mt-2 text-[15px] font-semibold">{f.name}</div>
                  <div className="text-gray-400 text-[12.5px] leading-snug line-clamp-3">{f.desc}</div>
                  <div className="mt-auto pt-2 text-left">
                    {kunci ? (
                      tombolLayanan(kunci, "text-[14px]")
                    ) : (
                      <button disabled className="text-gray-500 text-[14px]">
                        Segera hadir
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          {/* Formulir email + catatan untuk Gmail di kartu Featured. */}
          {mintaEmailUntuk === "gmail" && (
            <div className="mx-4 mt-3 bg-card2 rounded-3xl pt-3.5">
              {formulirEmail("gmail")}
            </div>
          )}
          {statusPerLayanan.gmail && !statusPerLayanan.gmail.configured && (
            <p className="mx-4 mt-3 text-gray-400 text-[13px] leading-snug">
              Koneksi Gmail belum diaktifkan: kredensial Google belum diisi
              di backend.
            </p>
          )}

          {SECTIONS.map((s) => (
            <div key={s.title}>
              <div className="flex items-center justify-between pr-4">
                <SectionTitle>{s.title}</SectionTitle>
                {/* Buka/tutup daftar penuh bagian ini (awal: 3 teratas). */}
                {s.items.length > 3 && (
                  <button
                    onClick={() =>
                      setSeksiTerbuka((p) => ({ ...p, [s.title]: !p[s.title] }))
                    }
                    className="text-gray-400 text-[15px] mt-6"
                  >
                    {seksiTerbuka[s.title] ? "Sembunyikan ›" : "See all ›"}
                  </button>
                )}
              </div>
              <div className="mx-4 bg-card2 rounded-3xl divide-y divide-white/5">
                {(seksiTerbuka[s.title] ? s.items : s.items.slice(0, 3)).map((it) => {
                  const kunci = NAMA_KE_LAYANAN[it.name];
                  return (
                    <div key={it.name}>
                      <div className="flex items-center gap-3 p-3.5">
                        <ServiceTile bg={it.icon} size={48}><LogoKonektor nama={it.name} /></ServiceTile>
                        <span className="flex-1 text-[16px]">{it.name}</span>
                        {kunci ? (
                          tombolLayanan(kunci)
                        ) : (
                          <button disabled className="text-gray-500 text-[16px]">
                            Segera hadir
                          </button>
                        )}
                      </div>
                      {/* Penjelasan jujur + formulir email di bawah layanan asli. */}
                      {kunci && catatanBelumAktif(kunci)}
                      {kunci && formulirEmail(kunci)}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
