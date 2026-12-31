import React, { lazy, Suspense, useRef } from "react";
const LatarFinlytic = lazy(() => import("./LatarFinlytic")); // latar 3D dimuat terpisah agar ringan

/* ================================================================
   Landing page VITY gaya Finlytic: judul besar dua baris dengan
   sapaan "kamu", vignette gelap halus, buku terbuka partikel samar
   di bawah tombol, dan panel dashboard transparan tembus ber-blur tipis,
   buku partikel di belakangnya terlihat menembus. Tanpa huruf, angka,
   atau simbol melayang; hanya empat ikon akademik garis tipis
   berkepekatan rendah, jauh di luar kotak judul dan tombol.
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

// Empat ikon akademik garis tipis di sisi luar hero: buku terbuka,
// dokumen, kalender, dan kaca pembesar. Kepekatan hanya 8-14 persen
// dan posisinya jauh dari judul serta tombol agar tidak mengganggu.
// Di layar sempit ikon disembunyikan karena tidak ada ruang di luar.
function IkonAkademik() {
  const kelas = "pointer-events-none absolute hidden text-[#d8e04a] lg:block";
  const garis = {
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.2,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    viewBox: "0 0 48 48",
    "aria-hidden": true,
  };
  return (
    <>
      {/* Buku terbuka di kiri atas */}
      <svg {...garis} className={`${kelas} left-1 top-16 h-16 w-16 opacity-[0.12]`}>
        <path d="M24 13c-4-3.2-9-4.4-15-4v25c6-.4 11 .8 15 4 4-3.2 9-4.4 15-4V9c-6-.4-11 .8-15 4Z" />
        <path d="M24 13v25" />
      </svg>
      {/* Dokumen di kanan atas */}
      <svg {...garis} className={`${kelas} right-1 top-24 h-14 w-14 opacity-[0.09]`}>
        <path d="M14 5h13l7 7v31H14Z" />
        <path d="M27 5v7h7M19 21h10M19 28h10M19 35h6" />
      </svg>
      {/* Kalender di kiri bawah */}
      <svg {...garis} className={`${kelas} left-3 top-[430px] h-14 w-14 opacity-[0.08]`}>
        <rect x="8" y="11" width="32" height="30" rx="3" />
        <path d="M8 20h32M16 6v9M32 6v9M15 28h.01M24 28h.01M33 28h.01M15 35h.01M24 35h.01" />
      </svg>
      {/* Kaca pembesar di kanan bawah */}
      <svg {...garis} className={`${kelas} right-3 top-[470px] h-16 w-16 opacity-[0.14]`}>
        <circle cx="21" cy="21" r="12" />
        <path d="m30 30 10 10" />
      </svg>
    </>
  );
}

// Panel dashboard pratinjau transparan tembus: latar gelap hanya
// sekitar 35 persen dengan blur tipis, sehingga buku partikel di
// belakangnya jelas terlihat menembus, tetapi teks di dalam panel
// tetap terbaca karena warnanya terang dan kontras.
function PanelDashboard() {
  return (
    <section className="rise-in rise-in-3 mx-0 mt-20 w-full overflow-hidden sm:mt-24 rounded-[22px] border border-[#f7f2e7]/10 bg-[rgba(13,18,13,0.35)] text-left shadow-[0_30px_90px_rgba(196,123,74,.26)] backdrop-blur-md">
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
        <aside className="hidden border-r border-[#f7f2e7]/10 px-3 py-5 sm:block">
          <nav className="space-y-2">
            {FITUR.map((f, i) => (
              <div
                key={f.judul}
                className={`rounded-md border-l-2 px-4 py-3 text-sm leading-5 ${
                  i === 0
                    ? "border-[#E2EE5E] bg-white/[0.04] font-medium text-[#f2f0c9]"
                    : "border-transparent text-[#e7dfcf]/70"
                }`}
              >
                {f.judul}
              </div>
            ))}
          </nav>
        </aside>
        <div className="relative p-5 pb-10 sm:p-7 sm:pb-11">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[12px] uppercase tracking-[0.18em] text-[#e7dfcf]/45">
                ASISTEN PRIBADI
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
            {/* Mask pudar yang lebih tegas di tepi bawah kartu desktop
                agar potongan daftar terasa disengaja seperti bisa digulir,
                bukan terpotong kasar; ruang bawah ekstra menjaga badge
                tetap terbaca penuh di atas zona pudar */}
            <div className="max-w-[92%] rounded-2xl rounded-bl-md border border-[#f7f2e7]/[0.08] bg-[rgba(21,26,19,0.32)] px-4 pb-10 pt-3.5 backdrop-blur-sm [mask-image:linear-gradient(to_bottom,black_calc(100%-30px),transparent)] sm:max-w-[82%] sm:pb-12 sm:[mask-image:linear-gradient(to_bottom,black_calc(100%-44px),rgba(0,0,0,0.55)_calc(100%-18px),transparent)]">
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
              {/* Badge metadata dengan ikon kecil di kiri teks agar
                  langsung terbaca sebagai chip sumber dan pengingat */}
              <div className="mt-3.5 flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#c47b4a]/45 bg-[#c47b4a]/12 px-3 py-1 text-[11.5px] font-medium text-[#e8bd98]">
                  {/* Ikon berkas teks untuk badge sumber dokumen */}
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">
                    <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z" />
                    <path d="M14 3v5h5M9 13h6M9 17h6" />
                  </svg>
                  Sumber: Materi_Pertemuan_4.pdf
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#d8e04a]/35 bg-[#d8e04a]/10 px-3 py-1 text-[11.5px] font-medium text-[#eef0bd]">
                  {/* Ikon lonceng untuk badge pengingat otomatis */}
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">
                    <path d="M6 9a6 6 0 1 1 12 0c0 5 2 6 2 6H4s2-1 2-6" />
                    <path d="M10 20a2 2 0 0 0 4 0" />
                  </svg>
                  Pengingat otomatis: belajar Bab 4, Kamis 19.00
                </span>
              </div>
            </div>
          </div>
          {/* Pudar halus di tepi bawah agar panel terasa bisa digulir,
              bukan terpotong; warnanya mengikuti transparansi panel
              agar tidak muncul strip pekat di dasar panel */}
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-[rgba(13,18,13,0.35)] via-[rgba(13,18,13,0.18)] to-transparent"
            aria-hidden="true"
          />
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
      {/* Vignette radial gelap halus hanya di belakang hero dan tombol
          agar teks terbaca bersih; tingginya dibatasi sebelum panel
          supaya buku partikel tetap tembus terlihat di belakang panel */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[600px] bg-[radial-gradient(ellipse_76%_58%_at_50%_38%,rgba(10,15,11,0.92),rgba(10,15,11,0.62)_58%,transparent_84%)]"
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

        {/* Bagian utama: judul besar, buku partikel samar di bawah tombol */}
        <main className="relative flex flex-1 flex-col items-center pt-12 text-center sm:pt-16">
          <IkonAkademik />
          <h1 className="rise-in max-w-3xl text-[38px] font-semibold leading-[1.18] tracking-tight sm:text-[58px]">
            Asisten AI pribadimu.
            <span className="mt-2 block font-serif font-normal italic leading-[1.28] text-[#eef0bd]">
              Fokus pada kuliahmu.
            </span>
          </h1>
          <p className="rise-in rise-in-1 mt-8 max-w-xl text-balance text-[16px] leading-[1.7] text-[#e5e5e5] sm:mt-9 sm:text-[18px] sm:leading-relaxed">
            Bertanya, membaca dokumen, mencari di web, dan mengurus jadwal
            dari satu tempat. <span className="whitespace-nowrap">Cepat, lancar, dan plong.</span>
          </p>
          <div className="rise-in rise-in-2 mt-11 flex flex-col items-center gap-3.5 sm:mt-12 sm:flex-row sm:gap-4">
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
          {/* Microcopy OTP disamakan persis di desktop dan HP; latar gelap
              blur tipis agar tetap terbaca di atas sayap buku partikel */}
          <p className="mt-6 inline-block rounded-full bg-black/50 px-4 py-1.5 text-sm leading-relaxed text-[#e5e5e5] backdrop-blur-sm">
            Tanpa kata sandi, cukup kode OTP
          </p>
          <a
            href="/diagram"
            className="mt-4 text-sm font-medium text-[#d8e04a] underline-offset-4 transition hover:underline"
          >
            Lihat diagram sistem VITY →
          </a>

          {/* Panel dashboard pratinjau */}
          <PanelDashboard />

          {/* Kartu fitur transparan tembus sekitar 35 persen dengan blur
              tipis, senada panel di atasnya agar latar menembus;
              kelas ditulis eksplisit karena latar glass-card di
              index.css akan menimpa utilitas latar Tailwind */}
          <section
            ref={fiturRef}
            className="mt-16 grid w-full scroll-mt-6 gap-4 text-left sm:grid-cols-2 lg:grid-cols-4"
          >
            {FITUR.map((f) => (
              <article
                key={f.judul}
                className="rounded-[24px] border border-white/[0.11] bg-[rgba(28,34,28,0.35)] p-5 shadow-[0_24px_70px_rgba(0,0,0,.45),inset_0_1px_0_rgba(255,255,255,.09)] backdrop-blur-md transition hover:-translate-y-1"
              >
                <h2 className="text-[17px] font-semibold">{f.judul}</h2>
                <p className="mt-2 text-[14px] leading-relaxed text-[#eee7d8]/75">
                  {f.isi}
                </p>
              </article>
            ))}
          </section>

          {/* Langkah memakai, kartunya transparan tembus senada panel
              dan kartu fitur di atasnya */}
          <section className="mt-14 w-full max-w-2xl text-left">
            <h2 className="text-center text-[22px] font-semibold">
              Cara memakainya
            </h2>
            <ol className="mt-6 space-y-3">
              {LANGKAH.map((langkah, i) => (
                <li
                  key={langkah}
                  className="flex items-start gap-4 rounded-[20px] border border-white/[0.11] bg-[rgba(28,34,28,0.35)] px-5 py-4 shadow-[0_24px_70px_rgba(0,0,0,.45),inset_0_1px_0_rgba(255,255,255,.09)] backdrop-blur-md"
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
          <a
            href="/diagram"
            className="mb-3 inline-block rounded-full border border-[#f7f2e7]/15 bg-[#f7f2e7]/[0.06] px-5 py-2 text-[13px] font-medium text-[#f4efe2]/85 backdrop-blur transition hover:bg-[#f7f2e7]/10"
          >
            Lihat diagram sistem →
          </a>
          <div>VITY &mdash; Cepet Lancar Dan Plong</div>
        </footer>
      </div>
    </div>
  );
}
