import React, { lazy, Suspense, useRef } from "react";
const LatarFinlytic = lazy(() => import("./LatarFinlytic")); // latar 3D dimuat terpisah agar ringan

/* ================================================================
   Landing page VITY gaya Finlytic: bola dunia kuning kapur bercahaya,
   judul besar dua baris, dan panel dashboard gelap.
   Isi tetap VITY dalam bahasa Indonesia.
   ================================================================ */

// Daftar fitur utama yang ditampilkan sebagai kartu.
const FITUR = [
  {
    judul: "Chat AI",
    isi: "Ngobrol dan bertanya apa saja, jawaban mengalir seperti percakapan biasa.",
  },
  {
    judul: "Tanya Dokumen",
    isi: "Unggah PDF, Word, atau teks, lalu tanya isinya. Jawaban disertai sumber dokumennya.",
  },
  {
    judul: "Cari Web",
    isi: "Butuh info terbaru? VITY mencari di web dan menunjukkan sumbernya.",
  },
  {
    judul: "Kalender & Drive",
    isi: "Hubungkan akun Google untuk melihat jadwal, berkas, dan email dari satu tempat.",
  },
];

// Langkah singkat cara memakai VITY.
const LANGKAH = [
  "Masuk dengan email atau nomor ponsel, tanpa kata sandi.",
  "Tulis pertanyaan, unggah dokumen, atau minta carikan di web.",
  "VITY menjawab dan mengingat percakapanmu.",
];

// Poin kisi-kisi pada contoh percakapan panel pratinjau, bukan data asli.
const POIN_KISI = [
  "Pengertian dan komponen sistem informasi",
  "Peran SI dalam pengambilan keputusan",
  "Jenis-jenis sistem informasi di organisasi",
  "Siklus pengembangan sistem (SDLC)",
  "Keamanan dan etika dalam sistem informasi",
];

// Panel dashboard pratinjau bergaya Finlytic dengan label contoh tampilan.
function PanelDashboard() {
  return (
    <section className="rise-in rise-in-3 mt-12 w-full overflow-hidden rounded-[22px] border border-[#f7f2e7]/10 bg-[#10150f]/88 text-left shadow-[0_30px_90px_rgba(196,123,74,.26)] backdrop-blur">
      <div className="flex items-center justify-between border-b border-[#f7f2e7]/10 px-5 py-4 sm:px-7">
        <div className="flex items-center gap-3">
          <span className="h-2.5 w-2.5 rounded-full bg-[#d8e04a] shadow-[0_0_14px_rgba(216,224,74,.85)]" />
          <span className="text-sm font-medium tracking-wide">Panel VITY</span>
        </div>
        <span className="rounded-full border border-[#c47b4a]/45 bg-[#c47b4a]/12 px-3 py-1 text-[11px] font-medium text-[#e8bd98]">
          Contoh tampilan
        </span>
      </div>
      <div className="grid sm:grid-cols-[190px_1fr]">
        <aside className="hidden border-r border-[#f7f2e7]/10 p-5 sm:block">
          {FITUR.map((f, i) => (
            <div
              key={f.judul}
              className={`mb-2 rounded-xl px-3.5 py-2.5 text-sm ${
                i === 0
                  ? "bg-[#d8e04a]/14 font-medium text-[#f2f0c9] shadow-[inset_3px_0_0_#d8e04a]"
                  : "text-[#e7dfcf]/55"
              }`}
            >
              {f.judul}
            </div>
          ))}
        </aside>
        <div className="p-5 sm:p-7">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[12px] uppercase tracking-[0.18em] text-[#e7dfcf]/45">
                Asisten pribadi
              </p>
              <p className="mt-1 text-2xl font-semibold">Siap membantu kuliahmu</p>
            </div>
            <span className="text-sm text-[#d8e04a]">● Aktif</span>
          </div>
          {/* Simulasi percakapan nyata sebagai contoh tampilan */}
          <div className="mt-6 space-y-4">
            <div className="flex justify-end">
              <p className="max-w-[85%] rounded-2xl rounded-br-md bg-[#d8e04a] px-4 py-3 text-[14px] font-medium leading-relaxed text-[#171a0b] sm:max-w-[70%]">
                Rangkum PDF Bab 4 Sistem Informasi dan buatkan 5 poin kisi-kisi UAS.
              </p>
            </div>
            <div className="max-w-[92%] rounded-2xl rounded-bl-md border border-[#f7f2e7]/[0.08] bg-[#f7f2e7]/[0.04] px-4 py-3.5 sm:max-w-[82%]">
              <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[#d8e04a]">VITY</p>
              <p className="mt-1.5 text-[14px] leading-relaxed text-[#f4efe2]/90">
                Bab 4 membahas bagaimana sistem informasi membantu organisasi
                mengambil keputusan, dari pengumpulan data sampai laporan untuk
                manajemen. Ini 5 poin kisi-kisi UAS-nya:
              </p>
              <ol className="mt-2.5 list-decimal space-y-1 pl-5 text-[13.5px] leading-relaxed text-[#e5e5e5]">
                {POIN_KISI.map((poin) => (
                  <li key={poin}>{poin}</li>
                ))}
              </ol>
              <div className="mt-3.5 flex flex-wrap gap-2">
                <span className="rounded-full border border-[#c47b4a]/45 bg-[#c47b4a]/12 px-3 py-1 text-[11.5px] font-medium text-[#e8bd98]">
                  Sumber: Materi_Pertemuan_4.pdf
                </span>
                <span className="rounded-full border border-[#d8e04a]/35 bg-[#d8e04a]/10 px-3 py-1 text-[11.5px] font-medium text-[#eef0bd]">
                  Pengingat otomatis: belajar Bab 4, Kamis 19.00
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// Komponen utama landing page, tombol masuk memanggil onMasuk.
export default function LandingPage({ onMasuk }) {
  const fiturRef = useRef(null);

  // Menggulir halaman ke bagian fitur dengan halus.
  const keFitur = () => {
    fiturRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="relative h-full overflow-y-auto overflow-x-hidden bg-[#0a0f0b] text-[#f7f2e7]">
      <Suspense fallback={null}><LatarFinlytic /></Suspense>
      {/* Vignette gelap di belakang teks hero agar tetap terbaca */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[860px] bg-[radial-gradient(ellipse_72%_48%_at_50%_34%,rgba(10,15,11,0.9),rgba(10,15,11,0.58)_55%,transparent_80%)]"
        aria-hidden="true"
      />

      <div className="relative mx-auto flex min-h-full w-full max-w-6xl flex-col px-5 py-4 sm:px-8">
        {/* Bilah atas: logo dan tombol masuk */}
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img src="/logo-vity.svg" alt="Logo VITY" width="40" height="40" className="h-10 w-10 drop-shadow-[0_6px_18px_rgba(216,224,74,.35)]" />
            <span className="text-lg font-semibold tracking-tight">VITY</span>
            <span className="hidden rounded-full border border-[#f7f2e7]/10 bg-[#f7f2e7]/5 px-3 py-1 text-[11px] tracking-[0.14em] text-[#e7dfcf]/55 sm:inline">
              ASISTEN AI PRIBADI
            </span>
          </div>
          <button
            onClick={onMasuk}
            className="rounded-full bg-[#d8e04a] px-5 py-2.5 text-sm font-semibold text-[#171a0b] shadow-[0_10px_30px_rgba(216,224,74,.32)] transition hover:bg-[#e8ef77] active:scale-[0.98]"
          >
            Masuk
          </button>
        </header>

        {/* Bagian utama: judul besar di depan bola dunia kuning kapur */}
        <main className="flex flex-1 flex-col items-center pt-12 text-center sm:pt-16">
          <h1 className="rise-in max-w-3xl text-[38px] font-semibold leading-[1.18] tracking-tight sm:text-[58px]">
            Asisten AI pribadi Anda.
            <span className="mt-2 block font-serif font-normal italic leading-[1.28] text-[#eef0bd]">
              Fokus pada kuliahmu.
            </span>
          </h1>
          <p className="rise-in rise-in-1 mt-7 max-w-xl text-[16px] leading-relaxed text-[#e5e5e5] sm:text-[18px]">
            Bertanya, membaca dokumen, mencari di web, dan mengurus jadwal
            dari satu tempat. Cepat, lancar, dan plong.
          </p>
          <div className="rise-in rise-in-2 mt-9 flex flex-col items-center gap-3 sm:flex-row">
            <button
              onClick={onMasuk}
              className="h-14 rounded-full bg-[#d8e04a] px-9 text-[16px] font-semibold text-[#171a0b] shadow-[0_14px_40px_rgba(216,224,74,.38)] transition hover:bg-[#e8ef77] active:scale-[0.99]"
            >
              Mulai sekarang
            </button>
            <button
              onClick={keFitur}
              className="h-14 rounded-full border border-[#f7f2e7]/15 bg-[#f7f2e7]/[0.06] px-8 text-[16px] font-medium backdrop-blur transition hover:bg-[#f7f2e7]/10 active:scale-[0.99]"
            >
              Lihat fitur
            </button>
          </div>
          <p className="mt-4 text-sm text-[#d4d4d4]">
            Tanpa kata sandi, cukup kode OTP
          </p>

          {/* Panel dashboard pratinjau */}
          <PanelDashboard />

          {/* Kartu fitur */}
          <section
            ref={fiturRef}
            className="mt-16 grid w-full scroll-mt-6 gap-4 text-left sm:grid-cols-2 lg:grid-cols-4"
          >
            {FITUR.map((f) => (
              <article
                key={f.judul}
                className="glass-card rounded-[24px] p-5 transition hover:-translate-y-1"
              >
                <h2 className="text-[17px] font-semibold">{f.judul}</h2>
                <p className="mt-2 text-[14px] leading-relaxed text-[#eee7d8]/60">
                  {f.isi}
                </p>
              </article>
            ))}
          </section>

          {/* Langkah memakai */}
          <section className="mt-14 w-full max-w-2xl text-left">
            <h2 className="text-center text-[22px] font-semibold">
              Cara memakainya
            </h2>
            <ol className="mt-6 space-y-3">
              {LANGKAH.map((langkah, i) => (
                <li
                  key={langkah}
                  className="glass-card flex items-start gap-4 rounded-[20px] px-5 py-4"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#d8e04a] text-sm font-semibold text-[#171a0b]">
                    {i + 1}
                  </span>
                  <span className="pt-1 text-[15px] leading-relaxed text-[#f4efe2]/80">
                    {langkah}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </main>

        <footer className="pb-2 text-center text-[12px] text-[#e7dfcf]/35">
          VITY &mdash; Cepet Lancar Dan Plong
        </footer>
      </div>
    </div>
  );
}
