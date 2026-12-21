import React, { useEffect, useState } from "react";
import { SheetHeader, SectionTitle, Toggle, I } from "./ui";
import { statusKalender } from "../lib/kalender";
import { statusDrive, statusGmail } from "../lib/google";

/* Kunci penyimpanan pilihan izin di perangkat ini. */
const KUNCI = "vity_izin";
const BAWAAN = { tindakan: "sebagian", web: "sebagian", proxy: false, tls: false, sni: true };

/* Membaca pilihan izin tersimpan; nilai rusak kembali ke bawaan. */
function bacaIzin() {
  try {
    return { ...BAWAAN, ...JSON.parse(localStorage.getItem(KUNCI) || "{}") };
  } catch {
    return { ...BAWAAN };
  }
}

/* Pilihan radio dengan tanda centang pada yang terpilih. */
function Choice({ title, desc, selected, onSelect }) {
  return (
    <button onClick={onSelect} className="w-full text-left py-3">
      <div className="flex items-center justify-between">
        <span className="text-[17px]">{title}</span>
        {selected && <span className="text-white">{I.check}</span>}
      </div>
      <div className="text-gray-400 text-[14px] mt-0.5 pr-8">{desc}</div>
    </button>
  );
}

export default function Izin({ onBack, bare = false }) {
  const [izin, setIzin] = useState(bacaIzin);
  const [lanjut, setLanjut] = useState(false);
  /* Baris kelola izin yang sedang dibuka penjelasannya. */
  const [terbuka, setTerbuka] = useState(null);
  /* Status konektor Google asli dari backend (null = belum terbaca). */
  const [konektor, setKonektor] = useState(null);
  const [pesan, setPesan] = useState("");

  /* Mengubah satu pilihan izin dan menyimpannya di perangkat ini. */
  const ubah = (nama, nilai) => {
    const baru = { ...izin, [nama]: nilai };
    setIzin(baru);
    try {
      localStorage.setItem(KUNCI, JSON.stringify(baru));
    } catch {
      /* abaikan: pilihan tetap berlaku selama halaman terbuka */
    }
  };

  /* Memeriksa konektor Google yang benar-benar terhubung untuk akun ini. */
  useEffect(() => {
    let aktif = true;
    const email = (() => {
      try {
        return localStorage.getItem("vity_user") || "";
      } catch {
        return "";
      }
    })();
    Promise.allSettled([statusKalender(email), statusDrive(email), statusGmail(email)]).then(
      (hasil) => {
        if (!aktif) return;
        const nama = ["Google Kalender", "Google Drive", "Gmail"];
        setKonektor(
          hasil.map((h, i) => ({
            nama: nama[i],
            terhubung: h.status === "fulfilled" && Boolean(h.value?.connected),
            terbaca: h.status === "fulfilled",
          }))
        );
      }
    );
    return () => {
      aktif = false;
    };
  }, []);

  /* Mengatur ulang semua pilihan izin ke bawaan dan menghapus simpanan. */
  const aturUlang = () => {
    setIzin({ ...BAWAAN });
    try {
      localStorage.removeItem(KUNCI);
    } catch {
      /* abaikan */
    }
    setPesan("Persetujuan sudah diatur ulang ke bawaan.");
  };

  const jumlahTerhubung = konektor ? konektor.filter((k) => k.terhubung).length : null;
  const grants = [
    {
      nama: "Konektor",
      jumlah: jumlahTerhubung === null ? "…" : jumlahTerhubung,
      isi: konektor ? (
        <ul className="space-y-1">
          {konektor.map((k) => (
            <li key={k.nama}>
              {k.nama}:{" "}
              {!k.terbaca
                ? "status tidak terbaca (backend tidak menjawab)"
                : k.terhubung
                  ? "terhubung"
                  : "belum terhubung"}
            </li>
          ))}
          <li className="text-gray-400">
            Hubungkan atau putuskan konektor dari halaman Konektor.
          </li>
        </ul>
      ) : (
        "Memeriksa status konektor…"
      ),
    },
    {
      nama: "Situs Web",
      jumlah: 0,
      isi: "VITY tidak membuka situs web atas nama Anda. Pencarian web hanya membaca hasil pencarian melalui Tavily saat Anda bertanya.",
    },
    {
      nama: "Artefak",
      jumlah: 0,
      isi: "Belum ada artefak yang diberi izin khusus. Berkas hasil obrolan tersimpan di perangkat ini.",
    },
    {
      nama: "Tugas terjadwal",
      jumlah: 0,
      isi: "VITY belum menjalankan tugas terjadwal, jadi belum ada izin untuk itu.",
    },
    {
      nama: "Protokol jaringan langsung",
      jumlah: 0,
      isi: "VITY hanya menghubungi backend-nya sendiri dan layanan yang Anda hubungkan (penyedia model bahasa, Tavily, dan Google). Tidak ada protokol jaringan lain yang diizinkan.",
    },
  ];

  return (
    <div>
      {!bare && <SheetHeader title="Izin" onBack={onBack} />}

      <div className="mx-4 mt-1 bg-card2 rounded-3xl px-5 py-2 divide-y divide-white/5">
        <Choice
          title="Minta beberapa tindakan"
          desc="Sebelum tindakan yang bisa membagikan informasi Anda atau membuat perubahan penting"
          selected={izin.tindakan === "sebagian"}
          onSelect={() => ubah("tindakan", "sebagian")}
        />
        <Choice
          title="Selalu tanyakan"
          desc="Sebelum tindakan apa pun"
          selected={izin.tindakan === "selalu"}
          onSelect={() => ubah("tindakan", "selalu")}
        />
      </div>

      <SectionTitle>Default akses web</SectionTitle>
      <div className="mx-4 bg-card2 rounded-3xl px-5 py-2 divide-y divide-white/5">
        <Choice
          title="Minta beberapa tindakan"
          desc="Saat informasi Anda mungkin dibagikan atau situs web tidak dikenal"
          selected={izin.web === "sebagian"}
          onSelect={() => ubah("web", "sebagian")}
        />
        <Choice
          title="Selalu tanyakan"
          desc="Tanyakan sebelum mengakses situs web apa pun"
          selected={izin.web === "selalu"}
          onSelect={() => ubah("web", "selalu")}
        />
      </div>
      <p className="px-5 mt-2 text-gray-400 text-[14px] leading-relaxed">
        Pilihan di atas tersimpan di perangkat ini sebagai preferensi Anda.
      </p>

      <SectionTitle>Kelola izin</SectionTitle>
      <div className="mx-4 bg-card2 rounded-3xl px-5 divide-y divide-white/5">
        {grants.map((g) => (
          <div key={g.nama} className="py-4">
            <button
              onClick={() => setTerbuka(terbuka === g.nama ? null : g.nama)}
              className="w-full flex items-center justify-between text-left"
            >
              <span className="text-[17px]">{g.nama}</span>
              <span className="flex items-center gap-2 text-gray-400 text-[16px]">
                {g.jumlah}
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  className="transition-transform"
                  style={{ transform: terbuka === g.nama ? "rotate(90deg)" : "none" }}
                >
                  <polyline points="9 18 15 12 9 6" />
                </svg>
              </span>
            </button>
            {terbuka === g.nama && (
              <div className="mt-2 text-[15px] text-gray-300 leading-relaxed">{g.isi}</div>
            )}
          </div>
        ))}
      </div>

      <button
        onClick={() => setLanjut(!lanjut)}
        className="w-full flex items-center justify-between px-5 mt-6"
      >
        <span className="text-gray-300 text-[17px] font-medium">Pengaturan jaringan lanjutan</span>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#888" strokeWidth="2.2" strokeLinecap="round"
          style={{ transform: lanjut ? "rotate(180deg)" : "none" }}>
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {lanjut && (
        <div className="mx-4 mt-2 bg-card2 rounded-3xl px-5 divide-y divide-white/5">
          <div className="py-4">
            <div className="flex items-center justify-between">
              <span className="text-[17px]">Proxy transparan</span>
              <Toggle checked={izin.proxy} onChange={(v) => ubah("proxy", v)} />
            </div>
            <p className="text-gray-400 text-[14px] mt-1 pr-16">Semua traffic harus melalui proxy HTTP eksplisit.</p>
          </div>
          <div className="py-4">
            <div className="flex items-center justify-between">
              <span className="text-[17px]">Intersepsi TLS</span>
              <Toggle checked={izin.tls} onChange={(v) => ubah("tls", v)} />
            </div>
            <p className="text-gray-400 text-[14px] mt-1 pr-16">Koneksi TLS hanya disadap jika diwajibkan oleh kebijakan.</p>
          </div>
          <div className="py-4">
            <div className="flex items-center justify-between">
              <span className="text-[17px]">Penolakan ketidakcocokan SNI</span>
              <Toggle checked={izin.sni} onChange={(v) => ubah("sni", v)} />
            </div>
            <p className="text-gray-400 text-[14px] mt-1 pr-16">Koneksi ditolak saat TLS SNI tidak cocok dengan destinasi.</p>
          </div>
          <p className="py-4 text-gray-400 text-[14px] leading-relaxed">
            Pengaturan jaringan ini tersimpan di perangkat ini sebagai
            preferensi. VITY yang berjalan lokal belum menerapkannya ke
            sambungan jaringan.
          </p>
        </div>
      )}

      <div className="mx-4 mt-4 bg-card2 rounded-3xl p-5">
        <button onClick={aturUlang} className="text-danger text-[17px]">
          Atur ulang persetujuan ke default
        </button>
      </div>
      {pesan && (
        <p className="mx-4 mt-3 rounded-2xl px-4 py-3 text-[14px] bg-green-500/10 text-green-400">
          {pesan}
        </p>
      )}
    </div>
  );
}
