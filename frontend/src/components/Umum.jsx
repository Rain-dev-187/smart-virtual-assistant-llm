import React, { useState } from "react";
import { SheetHeader, SectionTitle } from "./ui";
import { getTheme, setTheme, warnaTerang } from "../lib/theme";

const THEMES = [
  { name: "Planet", bg: "#d8e04a" },
  { name: "Tembaga", bg: "#c47b4a" },
  { name: "Krem", bg: "#f5e9d6" },
  { name: "Biru", bg: "#0a84ff" },
  { name: "Biru muda", bg: "#30b0ff" },
  { name: "Ungu", bg: "#a259ff" },
  { name: "Pink", bg: "#ff2d78" },
  { name: "Oranye", bg: "#ff9500" },
  { name: "Hijau", bg: "#30d158" },
];

/* Membaca nilai localStorage dengan aman (mode privat bisa menolak). */
function bacaLokal(kunci, bawaan) {
  try {
    return localStorage.getItem(kunci) || bawaan;
  } catch {
    return bawaan;
  }
}

/* Menyimpan nilai ke localStorage dengan aman. */
function simpanLokal(kunci, nilai) {
  try {
    localStorage.setItem(kunci, nilai);
  } catch {
    /* abaikan: pilihan tetap berlaku selama halaman terbuka */
  }
}

/* Baris yang bisa diklik untuk membuka penjelasan di bawahnya. */
function BarisInfo({ judul, keterangan, terbuka, onKlik, children }) {
  return (
    <div>
      <button onClick={onKlik} className="w-full flex items-center justify-between gap-3 text-left">
        <span>
          <span className="block text-[17px] font-medium">{judul}</span>
          {keterangan && <span className="block text-gray-400 text-[15px]">{keterangan}</span>}
        </span>
        <span
          className="text-gray-500 text-xl shrink-0 transition-transform"
          style={{ transform: terbuka ? "rotate(90deg)" : "none" }}
        >
          ›
        </span>
      </button>
      {terbuka && <div className="mt-3 text-[15px] text-gray-300 leading-relaxed">{children}</div>}
    </div>
  );
}

export default function Umum({ onBack, bare = false }) {
  /* Mode tampilan tersimpan di perangkat ini. */
  const [mode, setModeState] = useState(() => bacaLokal("vity_mode_tampilan", "otomatis"));
  const setMode = (k) => {
    setModeState(k);
    simpanLokal("vity_mode_tampilan", k);
  };
  /* Panel penjelasan yang sedang terbuka (akun/paket/bahasa). */
  const [panel, setPanel] = useState(null);
  const togglePanel = (nama) => setPanel(panel === nama ? null : nama);
  /* Bahasa antarmuka tersimpan; saat ini baru Bahasa Indonesia. */
  const [bahasa, setBahasaState] = useState(() => bacaLokal("vity_bahasa", "id"));
  const setBahasa = (k) => {
    setBahasaState(k);
    simpanLokal("vity_bahasa", k);
  };
  /* Akun yang sedang masuk, dibaca dari penyimpanan lokal saat login. */
  const akun = bacaLokal("vity_user", "");
  /* Warna tema tersimpan (bukan cuma centang): langsung mengubah aksen chat. */
  const [theme, setThemeState] = useState(() => {
    const i = THEMES.findIndex((t) => t.bg.toLowerCase() === getTheme().toLowerCase());
    return i >= 0 ? i : 0; // default Planet
  });
  const pilihTema = (i) => {
    setThemeState(i);
    setTheme(THEMES[i].bg);
  };

  return (
    <div>
      {!bare && <SheetHeader title="Umum" onBack={onBack} />}

      {/* Akun VITY yang sedang masuk; klik untuk melihat rinciannya. */}
      <div className="mx-4 mt-2 bg-card2 rounded-3xl p-4">
        <BarisInfo
          judul="Akun VITY"
          keterangan={akun || "Akun yang sedang masuk di perangkat ini"}
          terbuka={panel === "akun"}
          onKlik={() => togglePanel("akun")}
        >
          Anda masuk dengan kode OTP yang dikirim ke email
          {akun ? ` ${akun}` : " Anda"}. VITY adalah demo yang berjalan lokal,
          jadi tidak ada kata sandi akun yang disimpan di peramban ini. Untuk
          keluar, gunakan tombol Logout di menu Pengaturan.
        </BarisInfo>
      </div>

      {/* Penggunaan: VITY demo lokal, tidak ada paket atau token berbayar. */}
      <SectionTitle>Penggunaan</SectionTitle>
      <div className="mx-4 bg-card2 rounded-3xl p-5">
        <BarisInfo
          judul="Demo lokal, tanpa paket berbayar"
          keterangan="Tidak ada batas mingguan atau token tambahan"
          terbuka={panel === "paket"}
          onKlik={() => togglePanel("paket")}
        >
          VITY berjalan di komputer pengelolanya untuk penelitian dan demo
          kuliah. Jawaban AI memakai kunci API penyedia model bahasa yang
          diatur pengelola di server, jadi kuota pemakaian mengikuti penyedia
          tersebut, bukan paket di aplikasi ini. Tidak ada tombol upgrade
          karena tidak ada yang dijual.
        </BarisInfo>
      </div>

      {/* Bahasa antarmuka. */}
      <div className="mx-4 mt-4 bg-card2 rounded-3xl p-5">
        <BarisInfo
          judul="Bahasa"
          keterangan={bahasa === "id" ? "Bahasa Indonesia" : bahasa}
          terbuka={panel === "bahasa"}
          onKlik={() => togglePanel("bahasa")}
        >
          <button
            onClick={() => setBahasa("id")}
            className="w-full flex items-center justify-between py-2 text-left"
          >
            <span className="text-[16px] text-white">Bahasa Indonesia</span>
            {bahasa === "id" && <span className="text-accent">✓</span>}
          </button>
          <p className="text-gray-400">
            Saat ini antarmuka VITY baru tersedia dalam Bahasa Indonesia.
            Pilihan Anda tersimpan di perangkat ini.
          </p>
        </BarisInfo>
      </div>

      {/* Tampilan */}
      <SectionTitle>Tampilan</SectionTitle>
      <div className="mx-4 bg-card2 rounded-3xl p-5 space-y-5">
        <div className="flex items-center justify-between">
          <span className="text-[17px]">Mode</span>
          <div className="flex bg-card rounded-full p-1">
            {[
              ["terang", "☀"],
              ["gelap", "☾"],
              ["otomatis", "🖥"],
            ].map(([k, emo]) => (
              <button
                key={k}
                onClick={() => setMode(k)}
                className={`w-11 h-9 rounded-full flex items-center justify-center text-lg ${mode === k ? "bg-card2" : ""}`}
                aria-label={k}
              >
                {emo}
              </button>
            ))}
          </div>
        </div>
        {mode !== "gelap" && (
          <p className="text-gray-400 text-[14px] leading-relaxed">
            Pilihan mode tersimpan di perangkat ini. Tampilan VITY saat ini
            memakai tema gelap planet pikiran, jadi mode terang dan otomatis
            belum mengubah warna halaman.
          </p>
        )}
        <div className="flex items-center justify-between gap-3">
          <span className="text-[17px] shrink-0">Warna tema</span>
          {/* 7 lingkaran muat di layar sempit: boleh turun ke baris kedua. */}
          <div className="flex flex-wrap justify-end gap-2.5">
            {THEMES.map((t, i) => (
              <button
                key={t.name}
                onClick={() => pilihTema(i)}
                className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                style={{ background: t.bg }}
                aria-label={t.name}
              >
                {theme === i && (
                  <span className="text-sm" style={{ color: warnaTerang(t.bg) ? "#1c1c1e" : "#fff" }}>
                    ✓
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
