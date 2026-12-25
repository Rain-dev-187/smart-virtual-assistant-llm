import React, { useState } from "react";
import { SheetHeader, SectionTitle, I, ServiceTile } from "./ui";
import LogoKonektor from "./logoKonektor";

/* Panel penjelasan yang dibuka-tutup dari satu baris yang bisa diklik. */
function PanelKlik({ judul, ikon, terbuka, onKlik, children }) {
  return (
    <div className="p-4">
      <button onClick={onKlik} className="w-full flex items-center gap-4 text-left">
        {ikon}
        <span className="flex-1 text-[17px]">{judul}</span>
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#666"
          strokeWidth="2.2"
          strokeLinecap="round"
          className="transition-transform shrink-0"
          style={{ transform: terbuka ? "rotate(90deg)" : "none" }}
        >
          <polyline points="9 18 15 12 9 6" />
        </svg>
      </button>
      {terbuka && (
        <div className="mt-3 text-[15px] text-gray-300 leading-relaxed">{children}</div>
      )}
    </div>
  );
}

/* ---------- Dompet ---------- */
/* VITY demo lokal tidak melakukan pembelian, jadi belum ada metode
   pembayaran yang bisa ditambahkan. Barisnya tetap bisa diklik untuk
   membaca penjelasan jujurnya. */
export function Dompet({ onBack, bare = false }) {
  const [terbuka, setTerbuka] = useState(null);
  const methods = [
    { name: "Link by Stripe", icon: ["#00d66f", "›"] },
    { name: "Shop Pay", icon: ["#5a31f4", <span key="s" className="text-xs font-bold">shop</span>] },
  ];
  return (
    <div>
      {!bare && <SheetHeader title="Dompet" onBack={onBack} />}
      <p className="px-5 mt-1 text-[17px] leading-relaxed">
        VITY adalah demo yang berjalan lokal dan belum dapat melakukan
        pembelian atau transaksi untuk Anda, jadi belum ada metode
        pembayaran yang perlu ditambahkan.
      </p>
      <SectionTitle>Metode pembayaran</SectionTitle>
      <div className="mx-4 bg-card2 rounded-3xl divide-y divide-white/5">
        {methods.map((m) => (
          <PanelKlik
            key={m.name}
            judul={m.name}
            ikon={<ServiceTile bg={m.icon[0]} size={48}>{m.icon[1]}</ServiceTile>}
            terbuka={terbuka === m.name}
            onKlik={() => setTerbuka(terbuka === m.name ? null : m.name)}
          >
            {m.name} belum terhubung ke VITY. Tidak ada data kartu atau
            pembayaran yang disimpan di aplikasi ini. Bila kelak VITY
            mendukung pembelian, metode pembayaran akan ditambahkan dari
            halaman ini dengan persetujuan Anda.
          </PanelKlik>
        ))}
      </div>
    </div>
  );
}

/* ---------- Penyimpanan aman ---------- */
/* Keadaan sebenarnya: token konektor Google dan kunci API ada di server,
   pengaturan tampilan ada di peramban ini. Tidak ada kata sandi yang
   disimpan, dan tidak ada nilai rahasia yang ditampilkan. */
export function PenyimpananAman({ onBack, bare = false }) {
  const [terbuka, setTerbuka] = useState(null);
  const [pesan, setPesan] = useState("");
  const akun = (() => {
    try {
      return localStorage.getItem("vity_user") || "";
    } catch {
      return "";
    }
  })();

  /* Menghapus data tampilan lokal (tema, bahasa, mode, izin) saja;
     akun dan riwayat obrolan tidak disentuh. */
  const hapusDataLokal = () => {
    ["vity_theme", "vity_bahasa", "vity_mode_tampilan", "vity_izin", "vity_mode_chip"].forEach(
      (k) => {
        try {
          localStorage.removeItem(k);
        } catch {
          /* abaikan */
        }
      }
    );
    setPesan("Data tampilan lokal sudah dihapus. Muat ulang halaman untuk melihat tampilan bawaan.");
  };

  const baris = [
    {
      nama: "Akun masuk",
      isi: `Anda masuk dengan kode OTP ke email${akun ? ` ${akun}` : ""}. Tidak ada kata sandi yang disimpan di peramban ini; status masuk dan alamat email saja yang tersimpan lokal agar Anda tidak perlu masuk berulang kali.`,
    },
    {
      nama: "Token konektor Google",
      isi: "Bila Anda menghubungkan Google Kalender, Drive, atau Gmail, token aksesnya disimpan di server tempat VITY berjalan dan tidak pernah ditampilkan di aplikasi. Putuskan konektor dari halaman Konektor untuk menghapus token tersebut.",
    },
    {
      nama: "Kunci API",
      isi: "Kunci API penyedia model bahasa dan pencarian web diatur pengelola di server. Kunci itu tidak dikirim ke peramban Anda dan tidak bisa dilihat dari halaman ini.",
    },
    {
      nama: "Data di peramban ini",
      isi: "Tema warna, bahasa, mode tampilan, pilihan izin, dan daftar obrolan tersimpan di localStorage peramban ini. Data itu tidak dikirim ke mana pun selain backend VITY untuk riwayat obrolan.",
    },
  ];

  return (
    <div>
      {!bare && <SheetHeader title="Penyimpanan aman" onBack={onBack} />}
      <p className="px-5 mt-1 text-[17px] leading-relaxed">
        Berikut tempat data masuk dan rahasia VITY sebenarnya disimpan.
        Tidak ada nilai rahasia yang ditampilkan di halaman ini.
      </p>
      <div className="mx-4 mt-4 bg-card2 rounded-3xl divide-y divide-white/5">
        {baris.map((b) => (
          <PanelKlik
            key={b.nama}
            judul={b.nama}
            terbuka={terbuka === b.nama}
            onKlik={() => setTerbuka(terbuka === b.nama ? null : b.nama)}
          >
            {b.isi}
          </PanelKlik>
        ))}
      </div>
      <div className="mx-4 mt-4 bg-card2 rounded-3xl p-5">
        <button onClick={hapusDataLokal} className="text-danger text-[17px]">
          Hapus data tampilan lokal
        </button>
        <p className="text-gray-400 text-[14px] mt-1 leading-relaxed">
          Menghapus tema, bahasa, mode tampilan, dan pilihan izin di peramban
          ini. Akun dan riwayat obrolan tidak ikut terhapus.
        </p>
      </div>
      {pesan && (
        <p className="mx-4 mt-3 rounded-2xl px-4 py-3 text-[14px] bg-green-500/10 text-green-400">
          {pesan}
        </p>
      )}
    </div>
  );
}

/* ---------- Saluran pengiriman pesan ---------- */
/* Belum ada saluran pesan luar yang terhubung ke VITY; baris WhatsApp
   bisa diklik untuk membaca keadaan sebenarnya. */
export function Saluran({ onBack, bare = false }) {
  const [terbuka, setTerbuka] = useState(false);
  return (
    <div>
      {!bare && <SheetHeader title="Saluran pengiriman pesan" onBack={onBack} />}
      <p className="px-5 mt-1 text-[17px] leading-relaxed">
        Mengobrol dengan VITY di aplikasi pengiriman pesan lainnya.
      </p>
      <SectionTitle>Tersedia</SectionTitle>
      <div className="mx-4 bg-card2 rounded-3xl">
        <PanelKlik
          judul="WhatsApp"
          ikon={<ServiceTile bg="#25d366" size={48}><LogoKonektor nama="WhatsApp" warna="#fff" /></ServiceTile>}
          terbuka={terbuka}
          onKlik={() => setTerbuka(!terbuka)}
        >
          WhatsApp belum terhubung ke VITY. Saat ini VITY hanya dapat
          digunakan dari halaman web ini. Bila saluran WhatsApp kelak
          tersedia, penghubungannya akan dimulai dari halaman ini.
        </PanelKlik>
      </div>
    </div>
  );
}

/* ---------- Bantuan & dukungan ---------- */
/* Isi bantuan ditulis untuk VITY demo: panduan singkat di dalam aplikasi,
   dan formulir masukan/laporan yang tersimpan di perangkat ini. */
const PANDUAN = [
  {
    tanya: "Bagaimana cara bertanya ke VITY?",
    jawab:
      "Ketik pertanyaan di kolom chat lalu kirim. VITY memutuskan sendiri apakah pertanyaan perlu dicarikan ke internet, dijawab dari dokumen yang Anda unggah, atau dijawab langsung. Chip Cari web dan Tanya dokumen tetap bisa dinyalakan bila Anda ingin memaksa salah satu cara.",
  },
  {
    tanya: "Dokumen apa saja yang bisa diunggah?",
    jawab:
      "Berkas .pdf, .txt, .md, dan .docx. Sesudah diunggah, tanyakan isinya, misalnya \"isi nya apa saja\". PDF hasil pindaian dibaca dengan OCR.",
  },
  {
    tanya: "Kenapa konektor Google gagal terhubung?",
    jawab:
      "Pastikan pengelola sudah mengisi kredensial Google di server, API Kalender/Drive/Gmail sudah diaktifkan di Google Cloud, dan akun yang Anda pakai masuk sudah ditambahkan sebagai pengguna uji selama aplikasi OAuth berstatus pengujian.",
  },
  {
    tanya: "Jawaban VITY bisa dipercaya sepenuhnya?",
    jawab:
      "Tidak. Tanggapan dibuat oleh AI dan dapat keliru. Periksa kembali informasi penting, terutama untuk tugas dan keputusan.",
  },
];

/* Formulir masukan/laporan sederhana; tersimpan di perangkat ini karena
   belum ada layanan dukungan yang terhubung ke VITY. */
function FormulirMasukan({ jenis }) {
  const [teks, setTeks] = useState("");
  const [terkirim, setTerkirim] = useState(false);

  /* Menyimpan masukan ke localStorage perangkat ini. */
  const kirim = () => {
    if (!teks.trim()) return;
    try {
      const lama = JSON.parse(localStorage.getItem("vity_masukan") || "[]");
      lama.push({ jenis, teks: teks.trim(), waktu: new Date().toISOString() });
      localStorage.setItem("vity_masukan", JSON.stringify(lama));
    } catch {
      /* abaikan: tetap tampilkan terima kasih */
    }
    setTeks("");
    setTerkirim(true);
  };

  if (terkirim) {
    return (
      <p className="text-green-400">
        Terima kasih. {jenis === "laporan" ? "Laporan" : "Masukan"} Anda
        tersimpan di perangkat ini untuk dibaca tim pengembang VITY.
      </p>
    );
  }
  return (
    <div>
      <textarea
        value={teks}
        onChange={(e) => setTeks(e.target.value)}
        rows={4}
        placeholder={
          jenis === "laporan"
            ? "Jelaskan masalahnya: apa yang Anda lakukan dan apa yang terjadi…"
            : "Tulis masukan Anda untuk VITY…"
        }
        className="w-full bg-card rounded-2xl p-3 text-[15px] text-white placeholder:text-gray-500 outline-none resize-none"
      />
      <button
        onClick={kirim}
        disabled={!teks.trim()}
        className="mt-3 px-5 py-2.5 rounded-full bg-accent text-[var(--vity-on-accent,white)] text-[15px] font-medium disabled:opacity-50"
      >
        Kirim
      </button>
      <p className="text-gray-400 mt-2">
        Belum ada layanan dukungan yang terhubung, jadi kiriman tersimpan di
        perangkat ini saja.
      </p>
    </div>
  );
}

export function Bantuan({ onBack, bare = false }) {
  const [terbuka, setTerbuka] = useState(null);
  const toggle = (nama) => setTerbuka(terbuka === nama ? null : nama);
  return (
    <div>
      {!bare && <SheetHeader title="Bantuan & dukungan" onBack={onBack} />}
      <div className="mx-4 mt-2 bg-card2 rounded-3xl divide-y divide-white/5">
        <PanelKlik
          judul="Pusat Bantuan VITY"
          terbuka={terbuka === "pusat"}
          onKlik={() => toggle("pusat")}
        >
          <div className="space-y-4">
            {PANDUAN.map((p) => (
              <section key={p.tanya}>
                <h4 className="text-[16px] font-semibold text-white">{p.tanya}</h4>
                <p className="mt-1">{p.jawab}</p>
              </section>
            ))}
          </div>
        </PanelKlik>
        <PanelKlik
          judul="Kirimkan masukan"
          terbuka={terbuka === "masukan"}
          onKlik={() => toggle("masukan")}
        >
          <FormulirMasukan jenis="masukan" />
        </PanelKlik>
      </div>
      <div className="mx-4 mt-4 bg-card2 rounded-3xl">
        <PanelKlik
          judul="Laporkan masalah"
          ikon={<span className="text-gray-300">{I.bug}</span>}
          terbuka={terbuka === "laporan"}
          onKlik={() => toggle("laporan")}
        >
          <FormulirMasukan jenis="laporan" />
        </PanelKlik>
      </div>
    </div>
  );
}

/* ---------- Info hukum ---------- */

/* Isi dokumen hukum VITY. Teks ditulis jujur sesuai keadaan VITY saat ini:
   proyek penelitian/demo kuliah yang berjalan lokal, bukan layanan komersial.
   Jangan tambahkan klaim yang belum terbukti (enkripsi, sertifikasi, dsb.). */
const DOKUMEN_HUKUM = [
  {
    id: "privasi",
    judul: "Kebijakan Privasi VITY",
    isi: [
      {
        subjudul: "Tentang VITY",
        teks: "VITY adalah proyek penelitian dan demo kuliah yang berjalan lokal di komputer pengelolanya. VITY bukan layanan komersial dan tidak menjual data pengguna kepada siapa pun.",
      },
      {
        subjudul: "Data yang disimpan",
        teks: "VITY menyimpan alamat email dan data akun untuk masuk dengan kode OTP, riwayat obrolan Anda, dokumen yang Anda unggah untuk fitur tanya dokumen (RAG), serta token akses konektor Google (Kalender, Drive, dan Gmail) bila Anda menghubungkannya. Data tersebut tersimpan di basis data dan folder dokumen pada komputer tempat VITY berjalan.",
      },
      {
        subjudul: "Data yang dikirim ke layanan luar",
        teks: "Agar dapat menjawab, pesan Anda dikirim ke penyedia model bahasa (LLM) melalui API yang diatur pengelola. Pertanyaan pencarian web dikirim ke Tavily. Bila Anda menghubungkan konektor Google, VITY mengakses Kalender, Drive, atau Gmail Anda melalui API Google hanya untuk keperluan yang Anda minta. Layanan luar tersebut memiliki kebijakan privasinya masing-masing.",
      },
      {
        subjudul: "Penyimpanan lokal",
        teks: "Sebagian pengaturan tampilan, misalnya mode chip dan tema, disimpan di peramban Anda (localStorage). Data itu tidak dikirim ke mana pun.",
      },
      {
        subjudul: "Menghapus data Anda",
        teks: "Anda dapat menghapus obrolan dari daftar obrolan, menghapus dokumen yang pernah diunggah, dan memutuskan konektor Google dari halaman Konektor. Menghapus data di aplikasi menghapusnya dari penyimpanan VITY, tetapi salinan yang sudah terkirim ke layanan luar mengikuti kebijakan layanan tersebut.",
      },
      {
        subjudul: "Keamanan",
        teks: "Kunci API dan token konektor disimpan di sisi server dan tidak ditampilkan di aplikasi. Karena VITY adalah demo yang berjalan lokal, perlakukan data yang Anda masukkan sebagaimana data pada komputer pribadi pengelolanya, dan jangan unggah dokumen yang sangat rahasia.",
      },
    ],
  },
  {
    id: "ketentuan",
    judul: "Ketentuan Tambahan VITY",
    isi: [
      {
        subjudul: "Pemakaian demo",
        teks: "VITY disediakan sebagai demo penelitian untuk keperluan kuliah dan pembelajaran. Fitur dapat berubah, berhenti, atau dihapus sewaktu-waktu tanpa pemberitahuan, dan ketersediaannya tidak dijamin.",
      },
      {
        subjudul: "Jawaban AI dapat keliru",
        teks: "Tanggapan dibuat oleh AI. Beberapa mungkin tidak akurat atau tidak sesuai, termasuk jawaban dari pencarian web dan dokumen. Periksa kembali informasi penting sebelum menggunakannya untuk tugas, keputusan, atau keperluan lain.",
      },
      {
        subjudul: "Tanggung jawab pengguna",
        teks: "Anda bertanggung jawab atas dokumen yang Anda unggah dan kunci API yang Anda masukkan. Jangan unggah dokumen milik orang lain tanpa izin, dan jangan bagikan kunci API Anda kepada siapa pun, termasuk melalui obrolan.",
      },
      {
        subjudul: "Larangan penyalahgunaan",
        teks: "VITY tidak boleh digunakan untuk kegiatan melanggar hukum, menipu, mengganggu layanan lain, atau mengakses data orang lain tanpa hak. Pengelola dapat menghentikan akses demo bila ketentuan ini dilanggar.",
      },
    ],
  },
];

/* Menampilkan isi satu dokumen hukum dengan tombol kembali ke daftar. */
function IsiDokumenHukum({ dokumen, onKembali }) {
  return (
    <div>
      <div className="px-4 pt-2">
        <button
          onClick={onKembali}
          className="flex items-center gap-1 text-accent text-[16px]"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="15 18 9 12 15 6" />
          </svg>
          Info hukum
        </button>
      </div>
      <h3 className="px-5 mt-3 text-[20px] font-semibold text-white">{dokumen.judul}</h3>
      <div className="mx-4 mt-4 mb-6 bg-card2 rounded-3xl p-5 space-y-5">
        {dokumen.isi.map((bagian) => (
          <section key={bagian.subjudul}>
            <h4 className="text-[16px] font-semibold text-white">{bagian.subjudul}</h4>
            <p className="mt-1 text-[15px] text-gray-300 leading-relaxed">{bagian.teks}</p>
          </section>
        ))}
      </div>
    </div>
  );
}

/* Halaman Info hukum: daftar dokumen VITY; klik entri untuk membaca isinya
   di dalam aplikasi, tombol kembali untuk pulang ke daftar. */
export function InfoHukum({ onBack, bare = false }) {
  const [terbuka, setTerbuka] = useState(null);
  const dokumen = DOKUMEN_HUKUM.find((d) => d.id === terbuka);

  return (
    <div>
      {!bare && <SheetHeader title="Info hukum" onBack={onBack} />}
      {dokumen ? (
        <IsiDokumenHukum dokumen={dokumen} onKembali={() => setTerbuka(null)} />
      ) : (
        <>
          <p className="px-5 mt-1 text-[16px] text-gray-300 leading-relaxed">
            Tanggapan dibuat oleh AI. Beberapa mungkin tidak akurat atau tidak sesuai.{" "}
            <button className="text-accent" onClick={() => setTerbuka("ketentuan")}>
              Pelajari selengkapnya
            </button>
          </p>
          <div className="mx-4 mt-4 bg-card2 rounded-3xl divide-y divide-white/5">
            {DOKUMEN_HUKUM.map((d) => (
              <button
                key={d.id}
                onClick={() => setTerbuka(d.id)}
                className="w-full flex items-center justify-between p-5 text-[17px] text-left"
              >
                {d.judul}
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#666" strokeWidth="2.2" strokeLinecap="round">
                  <polyline points="9 18 15 12 9 6" />
                </svg>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/* ---------- Artefak / Library ---------- */
export function Artefak({ onBack, onClose }) {
  return (
    <div className="min-h-[70vh] flex flex-col">
      <div className="flex items-center justify-between px-5 py-4">
        <button onClick={onBack} className="flex items-center gap-1 text-[26px] font-bold">
          Semua artefak
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#888" strokeWidth="2.2" strokeLinecap="round">
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>
        <div className="flex items-center gap-3">
          <button className="w-11 h-11 rounded-full bg-card2 flex items-center justify-center text-xl" aria-label="Opsi">⋯</button>
          <button className="w-11 h-11 rounded-full bg-accent text-[var(--vity-on-accent,white)] flex items-center justify-center text-3xl leading-none" aria-label="Tambah">+</button>
        </div>
      </div>
      <div className="flex-1" />
      <button onClick={onClose} className="mx-5 mb-2 text-accent text-[16px]">Tutup</button>
    </div>
  );
}

/* ---------- Perangkat ---------- */
/* VITY belum mengelola daftar perangkat; yang ditampilkan hanya perangkat
   ini, dibaca dari peramban yang sedang membuka halaman. */
export function Perangkat({ onBack, bare = false }) {
  const [terbuka, setTerbuka] = useState(false);
  const akun = (() => {
    try {
      return localStorage.getItem("vity_user") || "";
    } catch {
      return "";
    }
  })();
  /* Nama perangkat sederhana dari data peramban, tanpa pelacakan. */
  const namaPerangkat = (() => {
    const ua = navigator.userAgent || "";
    if (/Android/i.test(ua)) return "Perangkat Android ini";
    if (/iPhone|iPad/i.test(ua)) return "Perangkat iOS ini";
    if (/Windows/i.test(ua)) return "Komputer Windows ini";
    if (/Macintosh/i.test(ua)) return "Komputer Mac ini";
    if (/Linux/i.test(ua)) return "Komputer Linux ini";
    return "Perangkat ini";
  })();

  return (
    <div>
      {!bare && <SheetHeader title="Perangkat" onBack={onBack} />}
      <p className="px-5 mt-1 text-[17px] leading-relaxed">
        Perangkat yang sedang membuka VITY.
      </p>
      <div className="mx-4 mt-4 bg-card2 rounded-3xl">
        <PanelKlik
          judul={namaPerangkat}
          ikon={
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-gray-300 shrink-0">
              <rect x="7" y="2.5" width="10" height="19" rx="2" />
              <rect x="2" y="6" width="10" height="14" rx="2" />
            </svg>
          }
          terbuka={terbuka}
          onKlik={() => setTerbuka(!terbuka)}
        >
          <ul className="space-y-1">
            <li>Akun masuk: {akun || "tidak terbaca"}</li>
            <li>Peramban: {navigator.userAgent}</li>
            <li className="text-gray-400">
              VITY belum menyimpan daftar perangkat lain yang pernah masuk,
              jadi hanya perangkat ini yang ditampilkan. Untuk keluar dari
              perangkat ini, gunakan tombol Logout di menu Pengaturan.
            </li>
          </ul>
        </PanelKlik>
      </div>
    </div>
  );
}
