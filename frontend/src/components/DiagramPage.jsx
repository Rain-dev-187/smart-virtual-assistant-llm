// Halaman diagram sistem VITY di rute /diagram.
// Enam diagram SVG inline hasil skill diagram-design, skin planet pikiran:
// obsidian, kuning kapur, lime, tembaga, putih hangat. String SVG ada di
// diagramSvg.js (dihasilkan buat_diagram.py, sudah lolos self_check dan
// verify_geometry dari skill). Wrapper overflow-x auto dengan min-width
// sama dengan lebar viewBox agar HP menggulir diagramnya, bukan halamannya.

import { DIAGRAM_SVG, LEBAR_DIAGRAM } from "./diagramSvg.js";

const WARNA = {
  latar: "#0a0f0b",
  garis: "rgba(247,242,231,0.14)",
  teks: "#f7f2e7",
  redup: "rgba(238,231,216,0.72)",
  kapur: "#d8e04a",
  tembaga: "#c47b4a",
};

const SERIF = "'Instrument Serif', Georgia, serif";
const SANS = "'Geist', 'Onest', system-ui, sans-serif";

// Satu diagram SVG: digulir mendatar di layar sempit, utuh di layar lebar.
function DiagramSvg({ slug }) {
  return (
    <div style={{ overflowX: "auto" }}>
      <div
        style={{ minWidth: LEBAR_DIAGRAM }}
        dangerouslySetInnerHTML={{ __html: DIAGRAM_SVG[slug] }}
      />
    </div>
  );
}

// Satu bagian diagram: nomor, judul serif, penjelasan singkat, lalu SVG-nya.
function Bagian({ nomor, judul, jelas, slug }) {
  return (
    <section
      style={{
        border: `1px solid ${WARNA.garis}`,
        borderRadius: 8,
        padding: "22px 20px",
        marginTop: 22,
        background: "rgba(13,18,13,0.6)",
      }}
    >
      <h2 style={{ margin: 0, fontSize: 26, fontWeight: 400, fontFamily: SERIF }}>
        <span style={{ color: WARNA.tembaga }}>{nomor}.</span> {judul}
      </h2>
      <p style={{ margin: "8px 0 18px", color: WARNA.redup, lineHeight: 1.65, fontSize: 14.5 }}>{jelas}</p>
      <DiagramSvg slug={slug} />
    </section>
  );
}

// Daftar diagram beserta rutenya: /diagram menampilkan semua,
// /diagram-<slug> menampilkan satu diagram saja (mis. /diagram-arsitektur).
const DAFTAR = [
  { slug: "arsitektur", judul: "Arsitektur Sistem", jelas: "Frontend React berbicara ke backend FastAPI. Backend yang mengurus database, LLM, modul Rust, pencarian web, konektor Google, dan email OTP — kunci API tidak pernah turun ke browser." },
  { slug: "alur-chat", judul: "Alur Chat", jelas: "Setiap pesan diarahkan dulu: chat biasa, tanya dokumen, atau cari web. Konteks disusun, LLM menjawab, lalu jawaban ditampilkan dan disimpan sebagai riwayat." },
  { slug: "rag-rust", judul: "RAG Rust (Tanya Dokumen)", jelas: "Dokumen dipotong dan diindeks oleh modul Rust lewat PyO3. Pencarian TF-IDF digabung embedding Gemini secara hybrid, potongan paling relevan menjadi konteks jawaban." },
  { slug: "login-otp", judul: "Login OTP", jelas: "Masuk tanpa kata sandi. Kode sekali pakai dikirim ke email, tersimpan ter-hash, dan percobaan masuk dibatasi supaya tidak bisa ditebak berulang." },
  { slug: "pencarian-web", judul: "Pencarian Web", jelas: "Pertanyaan yang butuh data terbaru diteruskan ke Tavily. Hasilnya diringkas beserta sumbernya, lalu LLM menyusun jawaban dari sumber tersebut." },
  { slug: "database", judul: "Database", jelas: "Delapan tabel utama menyimpan akun, kode OTP, sesi dan pesan chat, avatar, serta token konektor Google." },
];

// Pil navigasi antar diagram, yang sedang dibuka ditandai kuning kapur.
function NavDiagram({ aktif }) {
  const pil = (terpilih) => ({
    padding: "8px 16px", borderRadius: 6, fontSize: 13.5, fontWeight: 600,
    textDecoration: "none", whiteSpace: "nowrap",
    background: terpilih ? WARNA.kapur : "rgba(247,242,231,0.06)",
    color: terpilih ? "#171a0b" : WARNA.teks,
    border: `1px solid ${terpilih ? WARNA.kapur : WARNA.garis}`,
  });
  return (
    <nav aria-label="Pilih diagram" style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 22 }}>
      <a href="/diagram" style={pil(!aktif)}>Semua diagram</a>
      {DAFTAR.map((d) => (
        <a key={d.slug} href={`/diagram-${d.slug}`} style={pil(aktif === d.slug)}>{d.judul}</a>
      ))}
    </nav>
  );
}

// Halaman diagram: slug kosong berarti semua diagram, slug terisi satu saja.
export default function DiagramPage({ slug }) {
  const tampil = slug ? DAFTAR.filter((d) => d.slug === slug) : DAFTAR;
  return (
    <div style={{ minHeight: "100%", overflowY: "auto", background: WARNA.latar, color: WARNA.teks, fontFamily: SANS }}>
      <div style={{ maxWidth: 1020, margin: "0 auto", padding: "28px 20px 48px" }}>
        <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <img src="/logo-vity.svg" alt="Logo VITY" width="40" height="40" />
            <span style={{ fontSize: 18, fontWeight: 700 }}>VITY</span>
            <span style={{ fontSize: 11, letterSpacing: "0.14em", color: WARNA.redup }}>DIAGRAM SISTEM</span>
          </div>
          <a
            href="/"
            style={{
              background: WARNA.kapur, color: "#171a0b", fontWeight: 700, fontSize: 14,
              padding: "10px 20px", borderRadius: 6, textDecoration: "none",
            }}
          >
            ← Kembali
          </a>
        </header>

        <h1 style={{ fontSize: "clamp(32px, 6vw, 48px)", lineHeight: 1.15, margin: "36px 0 10px", fontFamily: SERIF, fontWeight: 400 }}>
          Cara VITY bekerja,{" "}
          <span style={{ fontStyle: "italic", color: "#eef0bd" }}>
            dari layar sampai mesinnya.
          </span>
        </h1>
        <p style={{ color: WARNA.redup, lineHeight: 1.7, maxWidth: 640, margin: 0 }}>
          Enam diagram berikut menggambarkan arsitektur, alur chat, RAG Rust, login OTP,
          pencarian web, dan database VITY apa adanya.
        </p>

        <NavDiagram aktif={slug} />

        {tampil.map((d) => (
          <Bagian key={d.slug} nomor={String(DAFTAR.indexOf(d) + 1)} judul={d.judul} jelas={d.jelas} slug={d.slug} />
        ))}

        <footer style={{ textAlign: "center", color: "rgba(231,223,207,0.4)", fontSize: 12, marginTop: 32 }}>
          VITY — Cepet Lancar Dan Plong
        </footer>
      </div>
    </div>
  );
}
