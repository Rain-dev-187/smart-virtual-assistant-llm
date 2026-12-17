import React, { useEffect, useState } from "react";
import { SheetHeader, SectionTitle, ServiceTile } from "./ui";
import {
  putuskanKalender,
  statusKalender,
  urlHubungkanKalender,
} from "../lib/kalender";

/* Panel Konektor.
   - Google Kalender adalah satu-satunya konektor yang sudah tersambung
     ke backend OAuth asli (/api/calendar/*): tombol Connect membuka
     halaman persetujuan Google, dan status "Terhubung" dibaca dari
     backend, bukan state lokal.
   - Konektor lain belum punya integrasi, jadi ditandai "Segera hadir"
     dan tombolnya nonaktif — tidak berpura-pura terhubung. */

const FEATURED = [
  { name: "Gmail", desc: "Anda bisa memberikan akses baca saja atau…", tile: ["#fff", <span key="g" className="text-[#ea4335]">M</span>] },
  { name: "Instagram", desc: "Ikuti kabar teman dan kreator yang Anda sukai", tile: ["linear-gradient(45deg,#f09433,#e6683c,#dc2743,#cc2366,#bc1888)", "📷"] },
  { name: "Withings", desc: "Lacak berat badan, tekanan darah, wakt…", tile: ["#fff", "💙"] },
];

const SECTIONS = [
  {
    title: "Productivity",
    items: [
      { name: "Google Kalender", icon: ["#fff", <span key="c" className="text-accent text-sm font-bold">31</span>] },
      { name: "Google Drive", icon: ["#fff", "🔺"] },
      { name: "Keuangan (Plaid)", icon: ["#0b2b3c", "▦"] },
      { name: "Google Sheets", icon: ["#fff", <span key="s" className="text-[#0f9d58]">⊞</span>] },
      { name: "Google Dokumen", icon: ["#fff", <span key="d" className="text-[#1a73e8]">🗎</span>] },
    ],
  },
  {
    title: "Social & Entertainment",
    items: [
      { name: "Facebook", icon: ["#1877f2", "f"] },
      { name: "Messenger", icon: ["#fff", <span key="m" className="text-[#0099ff]">💬</span>] },
      { name: "Threads", icon: ["#000", <span key="t" className="border border-gray-500 rounded-full px-1">@</span>] },
      { name: "Pesan Instagram", icon: ["linear-gradient(45deg,#f09433,#dc2743,#bc1888)", "✉"] },
      { name: "Spotify", icon: ["#1db954", "♪"] },
    ],
  },
  {
    title: "Health & Fitness",
    items: [
      { name: "Peloton", icon: ["#fff", <span key="p" className="text-black">Ⓟ</span>] },
      { name: "Function Health", icon: ["#f5e6d0", <span key="f" className="text-[#b06a2a]">◍</span>] },
      { name: "HealthEx", icon: ["#ff9f1c", "⚡"] },
    ],
  },
  {
    title: "Business",
    items: [
      { name: "Pengelola Bisnis Meta", icon: ["#fff", <span key="b" className="text-[#0082fb]">∞</span>] },
      { name: "GitHub", icon: ["#fff", <span key="g2" className="text-black">🐙</span>] },
      { name: "Canva", icon: ["linear-gradient(135deg,#00c4cc,#7d2ae8)", "C"] },
      { name: "Dropbox", icon: ["#fff", <span key="db" className="text-[#0061ff]">⧉</span>] },
      { name: "Zoom", icon: ["#2d8cff", <span key="z" className="text-xs">zoom</span>] },
    ],
  },
];

// Email pemilik kalender: yang pernah dipakai menghubungkan kalender,
// atau identitas login bila bentuknya email. Kosong bila belum diketahui
// (pengguna akan diminta mengisinya saat menekan Connect).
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
  // Status asli dari backend: null = masih memeriksa.
  const [status, setStatus] = useState(null);
  const [pesan, setPesan] = useState("");
  const [mintaEmail, setMintaEmail] = useState(false);
  const [sibuk, setSibuk] = useState(false);

  // Memuat ulang status kalender dari backend untuk email saat ini.
  async function muatStatus(emailDipakai = email) {
    try {
      setStatus(await statusKalender(emailDipakai));
    } catch (e) {
      setStatus({ configured: false, connected: false });
      setPesan(e.message);
    }
  }

  // Saat panel dibuka: tampilkan hasil kembali dari Google (bila ada di
  // URL), bersihkan query-nya, lalu periksa status asli ke backend.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("konektor") === "kalender") {
      if (params.get("status") === "terhubung") {
        setPesan("Google Kalender berhasil terhubung.");
      } else if (params.get("status") === "gagal") {
        setPesan(params.get("pesan") || "Koneksi Google Kalender gagal.");
      }
      window.history.replaceState(null, "", window.location.pathname);
    }
    muatStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Tombol Connect Google Kalender: minta URL persetujuan ke backend,
  // lalu arahkan browser ke halaman login Google.
  async function hubungkanKalender() {
    const emailBersih = email.trim();
    if (!emailBersih.includes("@")) {
      setMintaEmail(true);
      setPesan("Isi email akun Google yang kalendernya akan dihubungkan.");
      return;
    }
    setSibuk(true);
    setPesan("");
    try {
      const url = await urlHubungkanKalender(emailBersih);
      try {
        localStorage.setItem("vity_calendar_email", emailBersih);
      } catch {}
      window.location.href = url;
    } catch (e) {
      setPesan(e.message);
      setSibuk(false);
    }
  }

  // Tombol Putuskan: hapus kredensial tersimpan di backend, lalu
  // perbarui status yang ditampilkan.
  async function putuskan() {
    setSibuk(true);
    setPesan("");
    try {
      await putuskanKalender(email.trim());
      setPesan("Koneksi Google Kalender diputuskan.");
      await muatStatus();
    } catch (e) {
      setPesan(e.message);
    } finally {
      setSibuk(false);
    }
  }

  // Isi tombol baris Google Kalender mengikuti status asli backend.
  function tombolKalender() {
    if (status === null) {
      return <span className="text-gray-400 text-[16px]">Memeriksa…</span>;
    }
    if (!status.configured) {
      return (
        <span className="text-gray-400 text-[16px]">Belum aktif</span>
      );
    }
    if (status.connected) {
      return <span className="text-gray-400 text-[16px]">Terhubung</span>;
    }
    return (
      <button
        onClick={hubungkanKalender}
        disabled={sibuk}
        className="text-accent text-[16px] disabled:opacity-50"
      >
        {sibuk ? "Membuka Google…" : "Connect"}
      </button>
    );
  }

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
          {status?.connected ? (
            <div className="bg-card2 rounded-2xl p-4 flex items-center justify-between">
              <span className="text-[16px]">Google Kalender</span>
              <button
                onClick={putuskan}
                disabled={sibuk}
                className="text-danger text-[15px] disabled:opacity-50"
              >
                Putuskan
              </button>
            </div>
          ) : (
            <p className="text-gray-400 text-[15px]">Belum ada konektor yang terhubung.</p>
          )}
        </div>
      ) : (
        <div>
          <SectionTitle>Featured</SectionTitle>
          <div className="grid grid-cols-3 gap-3 px-4">
            {FEATURED.map((f) => (
              <div key={f.name} className="bg-card2 rounded-3xl p-3 flex flex-col">
                <ServiceTile bg={f.tile[0]}>{f.tile[1]}</ServiceTile>
                <div className="mt-2 text-[15px] font-semibold">{f.name}</div>
                <div className="text-gray-400 text-[12.5px] leading-snug line-clamp-3">{f.desc}</div>
                <button
                  disabled
                  className="mt-auto pt-2 text-gray-500 text-[14px] text-left"
                >
                  Segera hadir
                </button>
              </div>
            ))}
          </div>

          {SECTIONS.map((s) => (
            <div key={s.title}>
              <div className="flex items-center justify-between pr-4">
                <SectionTitle>{s.title}</SectionTitle>
                <button className="text-gray-400 text-[15px] mt-6">See all ›</button>
              </div>
              <div className="mx-4 bg-card2 rounded-3xl divide-y divide-white/5">
                {s.items.map((it) => (
                  <div key={it.name}>
                    <div className="flex items-center gap-3 p-3.5">
                      <ServiceTile bg={it.icon[0]} size={48}>{it.icon[1]}</ServiceTile>
                      <span className="flex-1 text-[16px]">{it.name}</span>
                      {it.name === "Google Kalender" ? (
                        tombolKalender()
                      ) : (
                        <button disabled className="text-gray-500 text-[16px]">
                          Segera hadir
                        </button>
                      )}
                    </div>
                    {/* Penjelasan jujur di bawah baris Google Kalender. */}
                    {it.name === "Google Kalender" && status && !status.configured && (
                      <p className="px-3.5 pb-3.5 text-gray-400 text-[13px] leading-snug">
                        Koneksi kalender belum diaktifkan: kredensial Google
                        belum diisi di backend.
                      </p>
                    )}
                    {it.name === "Google Kalender" && mintaEmail && (
                      <div className="px-3.5 pb-3.5 flex gap-2">
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="Email akun Google"
                          className="flex-1 bg-card rounded-xl px-3 py-2 text-[15px] outline-none"
                        />
                        <button
                          onClick={hubungkanKalender}
                          disabled={sibuk}
                          className="text-accent text-[15px] disabled:opacity-50"
                        >
                          Lanjut ke Google
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
