import React, { useState } from "react";
import { SheetHeader, SectionTitle, I, ServiceTile } from "./ui";

/* ---------- Dompet ---------- */
export function Dompet({ onBack, bare = false }) {
  const methods = [
    { name: "Link by Stripe", icon: ["#00d66f", "›"] },
    { name: "Shop Pay", icon: ["#5a31f4", <span key="s" className="text-xs font-bold">shop</span>] },
  ];
  return (
    <div>
      {!bare && <SheetHeader title="Dompet" onBack={onBack} />}
      <p className="px-5 mt-1 text-[17px] leading-relaxed">
        Tambahkan metode pembayaran untuk mengizinkan VITY melakukan pembelian dan transaksi yang aman untuk Anda.
      </p>
      <SectionTitle>Metode pembayaran</SectionTitle>
      <div className="mx-4 bg-card2 rounded-3xl divide-y divide-white/5">
        {methods.map((m) => (
          <div key={m.name} className="flex items-center gap-4 p-4">
            <ServiceTile bg={m.icon[0]} size={48}>{m.icon[1]}</ServiceTile>
            <span className="flex-1 text-[17px]">{m.name}</span>
            <button className="text-accent text-[16px]">Tambahkan</button>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------- Saluran pengiriman pesan ---------- */
export function Saluran({ onBack, bare = false }) {
  return (
    <div>
      {!bare && <SheetHeader title="Saluran pengiriman pesan" onBack={onBack} />}
      <p className="px-5 mt-1 text-[17px] leading-relaxed">
        Mengobrol dengan agen Anda di aplikasi pengiriman pesan lainnya.
      </p>
      <SectionTitle>Tersedia</SectionTitle>
      <div className="mx-4 bg-card2 rounded-3xl p-4 flex items-center gap-4">
        <ServiceTile bg="#25d366" size={48}>◉</ServiceTile>
        <span className="flex-1 text-[17px]">WhatsApp</span>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#666" strokeWidth="2.2" strokeLinecap="round">
          <polyline points="9 18 15 12 9 6" />
        </svg>
      </div>
    </div>
  );
}

/* ---------- Bantuan & dukungan ---------- */
export function Bantuan({ onBack, bare = false }) {
  const rows = ["Pusat Bantuan VITY", "Kirimkan masukan"];
  return (
    <div>
      {!bare && <SheetHeader title="Bantuan & dukungan" onBack={onBack} />}
      <div className="mx-4 mt-2 bg-card2 rounded-3xl divide-y divide-white/5">
        {rows.map((r) => (
          <button key={r} className="w-full flex items-center justify-between p-5 text-[17px] text-left">
            {r}
            <span className="text-gray-500">↗</span>
          </button>
        ))}
      </div>
      <div className="mx-4 mt-4 bg-card2 rounded-3xl p-5 flex items-center justify-between">
        <span className="text-[17px]">Laporkan masalah</span>
        <span className="text-gray-300">{I.bug}</span>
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

/* ---------- Perangkat (kosong, sesuai screenshot) ---------- */
export function Perangkat({ onBack, bare = false }) {
  return (
    <div className="min-h-[60vh] flex flex-col">
      {!bare && <SheetHeader title="Perangkat" onBack={onBack} />}
      <div className="flex-1 flex flex-col items-center justify-center text-gray-400 gap-3">
        <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
          <rect x="7" y="2.5" width="10" height="19" rx="2" />
          <rect x="2" y="6" width="10" height="14" rx="2" />
        </svg>
        <p className="text-[17px]">Tidak ditemukan perangkat.</p>
      </div>
    </div>
  );
}
