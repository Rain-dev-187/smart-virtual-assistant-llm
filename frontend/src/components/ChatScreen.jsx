import React, { useState, useRef, useEffect, useLayoutEffect } from "react";
import { VityAvatar, I, Lightbox, PdfViewer } from "./ui";
import { getDisplayName, teksSapaan } from "../lib/avatar";
import { simpanBlobUrl, ambilBlobUrl, urlFileLampiranAsync } from "../lib/lampiran";
import { simpanFile, ambilFile } from "../lib/fileStore";
import { renderMarkdown } from "../lib/markdown";
import { ambilStatusDokumen, unggahDokumen, tanyaDokumen } from "../lib/rag";
import { cariWeb, urlWebAman } from "../lib/search";

/* Sapaan awal: asisten memperkenalkan diri — bukan lagi contoh obrolan
   soal harga LLM. Nama mengikuti "Edit nama" di profil. */
const INITIAL = [
  {
    role: "asisten",
    sapaan: true,
    text: teksSapaan(getDisplayName()),
    waktu: Date.now(),
  },
];

/* Wiring backend issue #20: ChatScreen -> POST /api/chat.
   - API_URL default relatif (same origin); Vite memproxy /api ke backend
     di localhost:8000, jadi HP satu WiFi cukup ketik Network URL.
     Override lewat VITE_API_URL di frontend/.env bila backend di alamat lain.
   - session_id disimpan di localStorage supaya riwayat v0.2 nyambung antar
     kirim; backend mengembalikan session_id baru bila yang dikirim kosong.
   - Header X-API-Key hanya dikirim bila VITE_API_KEY diisi (backend mengaktifkan
     auth hanya bila API_KEY di .env backend terisi; kalau kosong, auth mati). */
const API_URL = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");
const API_KEY = import.meta.env.VITE_API_KEY || "";

/* Sesi backend (session_id) sekarang milik tiap obrolan dan diatur App
   lewat props — ChatScreen tidak lagi baca/tulis localStorage sendiri. */

/* Mode chip manual ("web" / "dokumen" / "" = otomatis) disimpan di
   localStorage supaya reload halaman tidak mematikan mode yang sedang
   menyala (temuan video demo 17 Des 2026). */
const KUNCI_MODE_CHIP = "vity_mode_chip";

// Membaca mode chip tersimpan; localStorage bisa tidak tersedia
// (mode privat/diblokir), jadi kegagalan dianggap mode otomatis.
function bacaModeChip() {
  try {
    return localStorage.getItem(KUNCI_MODE_CHIP) || "";
  } catch {
    return "";
  }
}

/* ---------- Pemisah hari di chat ----------
   Bukan jam di tiap pesan: hanya satu chip tiap ganti hari, di atas pesan
   pertama hari itu.
   - Dalam seminggu terakhir: nama hari + jam ("Rabu, 09.04").
   - Lebih dari seminggu lalu: nama hari + tanggal ("Rabu, 12 November 2026"). */
function hariYangSama(a, b) {
  const da = new Date(a), db = new Date(b);
  return da.getFullYear() === db.getFullYear() && da.getMonth() === db.getMonth() && da.getDate() === db.getDate();
}
function selisihHari(a, b) {
  const da = new Date(a); da.setHours(0, 0, 0, 0);
  const db = new Date(b); db.setHours(0, 0, 0, 0);
  return Math.round((db - da) / 86400000);
}
function labelPemisahHari(ts) {
  const hari = new Date(ts).toLocaleDateString("id-ID", { weekday: "long" });
  if (selisihHari(ts, Date.now()) <= 7) {
    const jam = new Date(ts).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
    return `${hari}, ${jam}`;
  }
  const tanggal = new Date(ts).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
  return `${hari}, ${tanggal}`;
}

export default function ChatScreen({ onOpenDrawer, onOpenMenu, onToggleChatSide, onOpenProfile, panelOpen = false, chat, sessionId = "", onMessagesChange = () => {}, onSessionIdChange = () => {}, onAddArtefak = () => {} }) {
  const [messages, setMessages] = useState(chat?.messages?.length ? chat.messages : INITIAL);
  const [draft, setDraft] = useState("");
  const [menu, setMenu] = useState(null); // {x, y, idx}
  const [replyTo, setReplyTo] = useState(null); // pesan yang dibalas
  const [sending, setSending] = useState(false); // balasan sedang diproses (avatar "working")
  const [konfirmasiBersihkan, setKonfirmasiBersihkan] = useState(false); // dialog bersihkan chat
  const [membersihkan, setMembersihkan] = useState(false); // proses hapus riwayat berjalan
  const [berhasilBersihkan, setBerhasilBersihkan] = useState(false); // denyut sukses tombol
  const pressTimer = useRef(null);

  /* Nama tampilan asisten (bisa diubah lewat "Edit nama" di profil):
     dipakai label kutipan balasan + sapaan awal. */
  const [namaAsisten, setNamaAsisten] = useState(getDisplayName());
  useEffect(() => {
    const onNama = (e) => {
      const nama = (e && e.detail) || getDisplayName();
      setNamaAsisten(nama);
      /* Sapaan awal ikut nama baru (selama masih jadi pesan pertama) */
      setMessages((ms) => (ms.length && ms[0].sapaan ? [{ ...ms[0], text: teksSapaan(nama) }, ...ms.slice(1)] : ms));
    };
    window.addEventListener("vity:display-name", onNama);
    return () => window.removeEventListener("vity:display-name", onNama);
  }, []);

  /* Ganti obrolan: muat pesan obrolan itu (sapaan ikut nama terbaru),
     dan bersihkan balasan/menu yang nyangkut dari obrolan sebelumnya. */
  useEffect(() => {
    if (!chat) return;
    setMessages(
      (chat.messages?.length ? chat.messages : INITIAL).map((mm, i) =>
        i === 0 && mm.sapaan ? { ...mm, text: teksSapaan(namaAsisten) } : mm
      )
    );
    setReplyTo(null);
    setMenu(null);
    setPicker(null);
  }, [chat?.id]);

  /* Tiap pesan berubah, simpan ke obrolan aktif (judul otomatis ikut).
     Lewati satu commit pertama setelah ganti obrolan: saat itu state
     `messages` masih milik obrolan lama, jadi menyimpannya akan menimpa
     obrolan baru dengan isi obrolan utama (side chat jadi nyatu). */
  const chatIdSebelumnya = useRef(chat?.id);
  useEffect(() => {
    if (chatIdSebelumnya.current !== chat?.id) {
      chatIdSebelumnya.current = chat?.id;
      return;
    }
    onMessagesChange(messages);
  }, [messages, chat?.id]);

  /* ---------- Auto-scroll area chat ----------
     Pesan baru diikuti otomatis hanya bila pengguna memang sedang di
     dekat dasar (<= 200px), seperti aplikasi chat umumnya. Bila ia
     sedang membaca riwayat jauh di atas, jawaban baru tidak memaksa
     tampilan turun — sebagai gantinya muncul tombol "Ke bawah" yang
     mengambang di atas input bar. Pesan yang dikirim pengguna sendiri
     selalu diikuti (ia baru saja mengirimnya), begitu pula indikator
     mengetik yang menyusulnya. */
  const AMBANG_DEKAT_BAWAH = 200; // px dari dasar yang masih dianggap "di bawah"
  const areaChatRef = useRef(null);
  /* Posisi terakhir pengguna relatif ke dasar, diperbarui tiap scroll
     manual. Disimpan di ref (bukan state) supaya keputusan auto-scroll
     memakai posisi SEBELUM pesan baru dirender — sesudah render, jarak
     ke dasar membesar oleh tinggi pesan baru itu sendiri. */
  const dekatBawahRef = useRef(true);
  const [tampilTombolBawah, setTampilTombolBawah] = useState(false);
  /* Penanda scroll yang digerakkan program (auto-scroll): selama ini
     aktif, handler scroll tidak mengubah status dekat/jauh, supaya
     tombol tidak berkedip muncul-hilang di tengah animasi halus. */
  const gulirProgramRef = useRef(false);
  const timerGulirProgramRef = useRef(null);
  /* Jejak render sebelumnya untuk membedakan: ganti obrolan, pesan baru
     masuk, dan indikator mengetik muncul. Saat obrolan diganti, pesan
     obrolan baru baru termuat satu render sesudahnya, jadi guliran ke
     dasar ditunda (perluGulirGantiRef) sampai daftar pesan benar-benar
     berganti — kalau tidak, posisi mendarat di dasar isi obrolan lama. */
  const sudahMulaiScrollRef = useRef(false);
  const chatIdScrollRef = useRef(null);
  const perluGulirGantiRef = useRef(false);
  const pesanSebelumGantiRef = useRef(null);
  const jumlahPesanRef = useRef(0);
  const sendingSebelumnyaRef = useRef(false);

  // Menghitung jarak (px) posisi scroll saat ini dari dasar area chat.
  const jarakDariBawah = (el) => el.scrollHeight - el.scrollTop - el.clientHeight;

  // Menyinkronkan status dekat/jauh + tombol dari posisi scroll nyata.
  const sinkronkanPosisiScroll = () => {
    const el = areaChatRef.current;
    if (!el) return;
    const dekat = jarakDariBawah(el) <= AMBANG_DEKAT_BAWAH;
    dekatBawahRef.current = dekat;
    setTampilTombolBawah(!dekat);
  };

  /* Menggulir area chat ke pesan terbawah. Halus secara bawaan, tetapi
     langsung (tanpa animasi) bila diminta atau pengguna memilih gerak
     dikurangi di sistemnya. Selama animasi berjalan status dikunci
     "dekat bawah"; sesudahnya posisi nyata disinkronkan lagi, jadi
     bila pengguna menyela animasi dengan scroll manual ke atas,
     tombol "Ke bawah" tetap muncul sebagaimana mestinya. */
  const gulirKeBawah = (perilaku = "smooth") => {
    const el = areaChatRef.current;
    if (!el) return;
    const kurangiGerak = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    dekatBawahRef.current = true;
    setTampilTombolBawah(false);
    gulirProgramRef.current = true;
    if (timerGulirProgramRef.current) clearTimeout(timerGulirProgramRef.current);
    el.scrollTo({ top: el.scrollHeight, behavior: kurangiGerak ? "auto" : perilaku });
    timerGulirProgramRef.current = setTimeout(() => {
      gulirProgramRef.current = false;
      sinkronkanPosisiScroll();
    }, 700);
  };

  /* Handler scroll manual pengguna: perbarui status dekat/jauh dan
     tombol. Scroll dari program (auto-scroll) diabaikan di sini —
     statusnya sudah dikunci oleh gulirKeBawah — kecuali animasinya
     sudah tiba di dasar, yang sekaligus melepas kuncinya. */
  const tanganiScrollChat = () => {
    const el = areaChatRef.current;
    if (!el) return;
    if (gulirProgramRef.current) {
      if (jarakDariBawah(el) <= 4) {
        gulirProgramRef.current = false;
        if (timerGulirProgramRef.current) clearTimeout(timerGulirProgramRef.current);
        dekatBawahRef.current = true;
        setTampilTombolBawah(false);
      }
      return;
    }
    sinkronkanPosisiScroll();
  };

  /* Keputusan auto-scroll tiap pesan/indikator berubah. useLayoutEffect
     supaya posisi diatur sebelum browser melukis frame berikutnya —
     tidak ada kedipan pesan lama lalu lompat. Jawaban panjang hasil
     render markdown tingginya sudah final saat effect ini jalan,
     jadi guliran halus mendarat tepat di dasar. */
  useLayoutEffect(() => {
    const pertamaKali = !sudahMulaiScrollRef.current;
    const gantiObrolan = !pertamaKali && chatIdScrollRef.current !== chat?.id;
    const pesanBaru = messages.length > jumlahPesanRef.current;
    const indikatorMuncul = sending && !sendingSebelumnyaRef.current;
    sudahMulaiScrollRef.current = true;
    chatIdScrollRef.current = chat?.id;
    jumlahPesanRef.current = messages.length;
    sendingSebelumnyaRef.current = sending;

    if (pertamaKali) {
      /* Chat pertama dibuka: pesan awal sudah termuat, langsung ke
         pesan terbawah tanpa animasi menelusuri seluruh riwayat. */
      gulirKeBawah("auto");
      return;
    }
    if (gantiObrolan) {
      /* Obrolan diganti: daftar pesan di layar masih milik obrolan
         lama untuk satu render ini. Tandai guliran tertunda; ia
         dijalankan pada render berikut saat pesan baru termuat. */
      perluGulirGantiRef.current = true;
      pesanSebelumGantiRef.current = messages;
      gulirKeBawah("auto");
      return;
    }
    if (perluGulirGantiRef.current && messages !== pesanSebelumGantiRef.current) {
      /* Pesan obrolan baru sudah termuat: mendarat di dasarnya. */
      perluGulirGantiRef.current = false;
      pesanSebelumGantiRef.current = null;
      gulirKeBawah("auto");
      return;
    }
    if (pesanBaru) {
      const terakhir = messages[messages.length - 1];
      if (terakhir?.role === "user" || dekatBawahRef.current) {
        gulirKeBawah("smooth");
      } else {
        /* Jawaban masuk saat pengguna membaca riwayat jauh di atas:
           jangan paksa turun, cukup tawarkan tombol "Ke bawah". */
        setTampilTombolBawah(true);
      }
      return;
    }
    if (indikatorMuncul && dekatBawahRef.current) {
      gulirKeBawah("smooth");
    }
  }, [messages, sending, chat?.id]);

  /* Bersihkan timer kunci auto-scroll saat layar ditutup. */
  useEffect(() => () => {
    if (timerGulirProgramRef.current) clearTimeout(timerGulirProgramRef.current);
  }, []);

  /* Unggah file dari chat: tombol + di samping kolom ketik membuka
     pemilih file bawaan HP (Galeri / Kamera / File / Drive). File yang
     dipilih TIDAK langsung terkirim — disiapkan dulu di atas kolom ketik
     (kayak di Muse) supaya bisa ngetik dulu; baru terkirim bareng pesan
     + masuk Artefak saat tekan kirim. Gambar dikecilkan dulu (maks 1024px,
     JPEG 0.8) supaya muat di localStorage. */
  const [lampiranSiap, setLampiranSiap] = useState([]);
  const [idxGambar, setIdxGambar] = useState(null);
  /* Daftar gambar di chat ini (buat geser kiri-kanan di penampil gambar). */
  const gambarPesan = messages.filter((m) => m.lampiran && m.lampiran.tipe === "gambar").map((m) => m.lampiran);
  const [pdfDibuka, setPdfDibuka] = useState(null);
  const fileInputRef = useRef(null);
  const tipeDariFile = (f) => {
    if (f.type.startsWith("image/")) return "gambar";
    if (f.type.startsWith("video/")) return "video";
    if (f.type.startsWith("audio/")) return "podcast";
    return "dokumen";
  };
  const formatUkuran = (b) => {
    if (b >= 1048576) return `${(b / 1048576).toFixed(1)} MB`;
    if (b >= 1024) return `${Math.round(b / 1024)} KB`;
    return `${b} B`;
  };
  const kecilkanGambar = (dataUrl) =>
    new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const s = Math.min(1, 1024 / Math.max(img.width, img.height));
        if (s >= 1) return resolve(dataUrl);
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * s);
        c.height = Math.round(img.height * s);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL("image/jpeg", 0.8));
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });
  const bacaFile = (f) =>
    new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = reject;
      r.readAsDataURL(f);
    });
  const pilihFile = async (e) => {
    const files = [...(e.target.files || [])];
    e.target.value = "";
    const baru = [];
    for (const f of files) {
      try {
        const id = `l${Date.now()}${Math.random().toString(36).slice(2, 7)}`;
        simpanBlobUrl(id, URL.createObjectURL(f));
        /* File asli disimpan utuh di IndexedDB supaya tetap bisa dibuka
           setelah tab di-reload (data URL di localStorage cuma muat <=1 MB). */
        simpanFile(id, f).catch(() => {});
        let dataUrl = null;
        if (f.type.startsWith("image/")) dataUrl = await kecilkanGambar(await bacaFile(f));
        else if (f.size <= 1048576) dataUrl = await bacaFile(f);
        baru.push({ id, nama: f.name, tipe: tipeDariFile(f), ukuran: formatUkuran(f.size), dataUrl });
      } catch {}
    }
    if (baru.length) setLampiranSiap((p) => [...p, ...baru]);
  };
  const hapusLampiranSiap = (i) => setLampiranSiap((p) => p.filter((_, j) => j !== i));
  /* Ketuk file di chat: PDF dibuka di penampil dalam aplikasi, file lain
     dibuka di tab baru. Kalau byte-nya sudah tidak ada (file lama yang
     di-upload sebelum perbaikan IndexedDB), beri tahu user, jangan diam. */
  const bukaLampiranChat = async (l) => {
    const url = await urlFileLampiranAsync(l);
    if (!url) {
      window.alert("File ini tidak bisa dibuka lagi. Upload ulang filenya ya.");
      return;
    }
    if ((l.nama || "").toLowerCase().endsWith(".pdf")) setPdfDibuka({ url, nama: l.nama });
    else window.open(url, "_blank");
  };
  /* Ketuk gambar di chat: buka penampil layar penuh (bisa geser ke gambar
     lain di chat ini). */
  const bukaGambarChat = (l) => {
    const idx = gambarPesan.findIndex((x) => x.id === l.id);
    if (idx >= 0) setIdxGambar(idx);
  };

  /* ---------- Tanya dokumen (RAG, issue #25) ----------
     Chip toggle "Tanya dokumen" di atas kolom ketik adalah pilihan
     manual: menyala = pertanyaan dikirim ke /api/rag/query dan jawaban
     tampil beserta sumbernya. Kedua chip mati = mode otomatis ke
     /api/chat; backend memutuskan sendiri rute web/dokumen/chat,
     jadi pengguna tidak wajib menekan chip dulu baru dijawab.
     Tombol buku di samping tombol + mengunggah dokumen
     (.txt/.md/.pdf/.docx) ke /api/rag/upload; setelah unggah berhasil
     mode dokumen otomatis menyala, jadi pengguna langsung bisa
     bertanya isi dokumennya. Mode chip yang menyala disimpan di
     localStorage agar reload tidak mematikannya. */
  const [modeDokumen, setModeDokumen] = useState(() => bacaModeChip() === "dokumen");
  /* Mode Cari web (Tavily, issue #38): chip toggle di samping chip
     Tanya dokumen. Keduanya saling eksklusif — menyalakan satu
     mematikan yang lain, supaya jelas pertanyaan dijawab dari mana. */
  const [modeWeb, setModeWeb] = useState(() => bacaModeChip() === "web");

  /* Simpan mode chip tiap berubah (termasuk dinyalakan otomatis
     sesudah unggah dokumen), supaya pilihan pengguna selamat reload. */
  useEffect(() => {
    try {
      localStorage.setItem(
        KUNCI_MODE_CHIP,
        modeDokumen ? "dokumen" : modeWeb ? "web" : ""
      );
    } catch { /* localStorage tidak tersedia: mode hanya hidup sesi ini */ }
  }, [modeDokumen, modeWeb]);

  // Menyalakan/mematikan mode Tanya dokumen; menyalakannya mematikan
  // mode Cari web (saling eksklusif).
  const alihModeDokumen = () => {
    setModeDokumen((v) => !v);
    setModeWeb(false);
  };

  // Menyalakan/mematikan mode Cari web; menyalakannya mematikan mode
  // Tanya dokumen (saling eksklusif).
  const alihModeWeb = () => {
    setModeWeb((v) => !v);
    setModeDokumen(false);
  };
  const [statusDokumen, setStatusDokumen] = useState(null); // dari GET /api/rag/status
  const [unggahDokumenProses, setUnggahDokumenProses] = useState(null); // nama berkas yang sedang diunggah/diindeks
  const dokumenInputRef = useRef(null);

  /* Muat status dokumen sekali saat layar dibuka, supaya chip bisa
     menampilkan jumlah dokumen termuat. Backend mati = diam saja
     (chip tetap tampil tanpa angka), chat biasa tidak terganggu. */
  useEffect(() => {
    let aktif = true;
    ambilStatusDokumen()
      .then((s) => { if (aktif) setStatusDokumen(s); })
      .catch(() => {});
    return () => { aktif = false; };
  }, []);

  /* Unggah satu dokumen untuk RAG. PDF hasil pindai di-OCR backend dan
     bisa puluhan detik, jadi selama menunggu tampilkan indikator
     memproses (chip berputar di atas kolom ketik) — UI tidak terlihat
     macet dan pengguna masih bisa mengetik. */
  const pilihDokumenRag = async (e) => {
    const file = (e.target.files || [])[0];
    e.target.value = "";
    if (!file || unggahDokumenProses) return;
    setUnggahDokumenProses(file.name);
    try {
      const status = await unggahDokumen(file);
      setStatusDokumen(status);
      setModeDokumen(true);
      setModeWeb(false);
      setMessages((m) => [
        ...m,
        {
          role: "asisten",
          text: `Dokumen "${file.name}" sudah terindeks. Sekarang ada ${status.jumlah_dokumen} dokumen (${status.jumlah_potongan} potongan) yang bisa ditanyakan — mode Tanya dokumen menyala, silakan tanya isinya.`,
          waktu: Date.now(),
        },
      ]);
    } catch (err) {
      setMessages((m) => [
        ...m,
        {
          role: "asisten",
          text: `Gagal mengunggah dokumen "${file.name}": ${err && err.message ? err.message : "backend tidak terjangkau. Pastikan backend jalan, lalu coba lagi."}`,
          waktu: Date.now(),
        },
      ]);
    } finally {
      setUnggahDokumenProses(null);
    }
  };

  const send = async () => {
    const text = draft.trim();
    const lampiran = lampiranSiap;
    if ((!text && !lampiran.length) || sending) return;
    /* Kutipan balasan ikut tersimpan di pesan yang dikirim — jadi setelah
       balasan asisten muncul pun, bubble ini tetap menunjukkan pesan apa
       yang dibalas (bukan cuma pratinjau di atas kolom ketik). Disimpan
       sebagai salinan teks, jadi tetap ada walau pesan aslinya dihapus. */
    const quoted = replyTo;
    setDraft("");
    setReplyTo(null);
    setLampiranSiap([]);
    /* Lampiran yang disiapkan ikut terkirim bareng pesan ini — satu bubble
       per lampiran (bubble pertama membawa teksnya), lalu masuk Artefak. */
    const pesanBaru = [];
    if (text) {
      pesanBaru.push({
        role: "user",
        text,
        waktu: Date.now(),
        replyTo: quoted ? { text: quoted.text, role: quoted.role } : null,
        ...(lampiran[0] ? { lampiran: lampiran[0] } : {}),
      });
    }
    for (let i = text ? 1 : 0; i < lampiran.length; i++) {
      pesanBaru.push({ role: "user", text: "", waktu: Date.now(), lampiran: lampiran[i] });
    }
    setMessages((m) => [...m, ...pesanBaru]);
    for (const l of lampiran) onAddArtefak(l.nama, l.tipe, l.dataUrl, ambilBlobUrl(l.id), l.id);
    /* Lampiran dokumen (.pdf/.txt/.md/.docx) diunggah ke RAG dulu
       supaya isinya benar-benar bisa ditanyakan. Sebelumnya lampiran
       tombol + hanya jadi kartu artefak dan tidak pernah sampai ke
       backend, jadi pertanyaan "isi dokumen ini apa saja" dijawab dari
       dokumen lama yang tidak berhubungan (temuan uji 17 Des 2026;
       .docx ikut diam-diam tidak terindeks pada video demo hari yang
       sama). */
    const dokumenLampiran = lampiran.filter((l) =>
      /\.(pdf|txt|md|docx)$/i.test(l.nama || "")
    );
    /* Lampiran berkas dengan format yang tetap tidak didukung RAG
       (mis. .xlsx/.pptx) tidak boleh diam-diam tidak terindeks:
       beri peringatan jelas di chat bahwa isinya tidak bisa
       ditanyakan. Gambar/video/audio tidak diperingatkan karena
       memang bukan untuk tanya dokumen. */
    const lampiranTakDidukung = lampiran.filter(
      (l) =>
        l.tipe === "dokumen" && !/\.(pdf|txt|md|docx)$/i.test(l.nama || "")
    );
    if (lampiranTakDidukung.length) {
      setMessages((m) => [
        ...m,
        {
          role: "asisten",
          text: `Berkas ${lampiranTakDidukung.map((l) => `"${l.nama}"`).join(", ")} tidak terindeks karena formatnya belum didukung untuk tanya dokumen. Format yang didukung: .pdf, .txt, .md, dan .docx. Berkasnya tetap tersimpan sebagai lampiran, tetapi isinya tidak bisa ditanyakan.`,
          waktu: Date.now(),
        },
      ]);
    }
    /* Cuma lampiran bukan dokumen tanpa teks: tidak ada yang
       ditanyakan ke backend. */
    if (!text && !dokumenLampiran.length) return;
    /* Selama progress berjalan avatar beranimasi "working" + indikator mengetik */
    setSending(true);
    try {
      let pakaiDokumen = modeDokumen;
      if (dokumenLampiran.length) {
        for (const l of dokumenLampiran) {
          const blob = await ambilFile(l.id);
          if (!blob) {
            throw new Error(
              `File "${l.nama}" tidak bisa dibaca lagi dari penyimpanan browser. Unggah ulang lewat tombol buku di samping kolom ketik.`
            );
          }
          const status = await unggahDokumen(new File([blob], l.nama));
          setStatusDokumen(status);
        }
        /* Dokumen baru terindeks: pertanyaan pesan ini dijawab dari
           dokumen, dan chip Tanya dokumen dinyalakan untuk berikutnya. */
        pakaiDokumen = true;
        setModeDokumen(true);
        setModeWeb(false);
        if (!text) {
          setMessages((m) => [
            ...m,
            {
              role: "asisten",
              text: `Dokumen ${dokumenLampiran.map((l) => `"${l.nama}"`).join(", ")} sudah terindeks. Mode Tanya dokumen menyala — silakan tanya isinya.`,
              waktu: Date.now(),
            },
          ]);
          return;
        }
      }
      if (modeWeb && !pakaiDokumen) {
        /* Mode Cari web: pertanyaan dijawab dari hasil pencarian web
           (Tavily) lewat /api/search/query; sumbernya ikut disimpan di
           pesan agar tampil sebagai tautan di bawah jawaban. Bila
           SEARCH_API_KEY backend belum diisi, backend menjawab mode
           "search-not-active" dan UI menampilkan petunjuknya. */
        const data = await cariWeb(text);
        setMessages((m) => [
          ...m,
          {
            role: "asisten",
            text:
              data.mode === "search-not-active"
                ? "Pencarian web belum aktif. Isi SEARCH_API_KEY di backend/.env (kunci API Tavily dari tavily.com), lalu restart backend."
                : data.answer || "(backend tidak mengembalikan jawaban)",
            waktu: Date.now(),
            sumberWeb: data.mode === "search-not-active" ? [] : data.sources || [],
          },
        ]);
      } else if (pakaiDokumen) {
        /* Mode Tanya dokumen: pertanyaan dijawab dari dokumen termuat
           lewat /api/rag/query; sumbernya ikut disimpan di pesan agar
           tampil di bawah jawaban dan bisa dilacak. */
        const data = await tanyaDokumen(text);
        setMessages((m) => [
          ...m,
          {
            role: "asisten",
            text: data.jawaban || "(backend tidak mengembalikan jawaban)",
            waktu: Date.now(),
            sumberDokumen: data.sumber || [],
          },
        ]);
      } else {
        const headers = { "Content-Type": "application/json" };
        if (API_KEY) headers["X-API-Key"] = API_KEY;
        const res = await fetch(`${API_URL}/api/chat`, {
          method: "POST",
          headers,
          body: JSON.stringify({ message: text, session_id: sessionId }),
        });
        if (!res.ok) {
          throw new Error(res.status === 401 ? "unauthorized" : `http-${res.status}`);
        }
        const data = await res.json();
        if (data.session_id) onSessionIdChange(data.session_id);
        /* Mode otomatis: backend bisa merutekan pertanyaan ke pencarian
           web atau dokumen tanpa chip menyala. Sumbernya disimpan sama
           seperti mode chip manual, plus penanda rute agar tampil label
           halus "dari pencarian web" / "dari dokumen" di bawah jawaban. */
        setMessages((m) => [
          ...m,
          {
            role: "asisten",
            text: data.reply || "(backend tidak mengembalikan balasan)",
            waktu: Date.now(),
            sumberWeb: data.sumber_web || [],
            sumberDokumen: data.sumber_dokumen || [],
            ruteOtomatis: data.rute && data.rute !== "chat" ? data.rute : null,
          },
        ]);
      }
    } catch (err) {
      const errText =
        err && err.message === "unauthorized"
          ? "Gagal: API key ditolak backend (401). Cek VITE_API_KEY di .env frontend, lalu refresh halaman."
          : modeWeb && err && err.message && !/failed to fetch|networkerror/i.test(err.message)
            ? `Gagal mencari di web: ${err.message}`
            : (modeDokumen || dokumenLampiran.length) && err && err.message && !/failed to fetch|networkerror/i.test(err.message)
              ? `Gagal bertanya ke dokumen: ${err.message}`
              : "Gagal menghubungi backend. Pastikan backend jalan (uvicorn app.main:app --reload --port 8000), lalu kirim ulang pesanmu.";
      setMessages((m) => [...m, { role: "asisten", text: errText, waktu: Date.now() }]);
    } finally {
      setSending(false);
    }
  };

  /* Buka menu konteks (klik kanan / tahan lama) */
  const openMenu = (clientX, clientY, idx) => {
    setPicker(null);
    const w = 220, h = 230;
    const x = Math.min(clientX, window.innerWidth - w - 12);
    const y = Math.min(clientY, window.innerHeight - h - 12);
    setMenu({ x, y, idx });
  };
  const onContextMenu = (e, idx) => {
    e.preventDefault();
    openMenu(e.clientX, e.clientY, idx);
  };
  const onTouchStart = (e, idx) => {
    const t = e.touches[0];
    pressTimer.current = setTimeout(() => openMenu(t.clientX, t.clientY, idx), 550);
  };
  const onTouchEnd = () => clearTimeout(pressTimer.current);
  const onTouchMove = () => clearTimeout(pressTimer.current);

  /* Salin teks — navigator.clipboard hanya ada di konteks aman (https /
     localhost), jadi di HP lewat IP LAN (http) clipboard tidak ada dan
     tombol salin diam-diam tidak bekerja. Fallback: textarea sementara +
     execCommand("copy") yang jalan di konteks biasa. */
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);
  const showToast = (text) => {
    setToast(text);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 1800);
  };
  const copyText = async (text) => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch { /* lanjut ke fallback */ }
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.top = "0";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, ta.value.length);
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  };

  /* Hapus pesan minta konfirmasi dulu (dialog Batal / Hapus). */
  const [confirmHapus, setConfirmHapus] = useState(null); // index pesan atau null

  /* Reaksi emoji ala Muse: satu reaksi per pesan, ketuk emoji yang sama
     untuk melepas. Picker dibuka dari tombol Tanggapi di samping bubble. */
  const EMOJI_REAKSI = ["👍", "❤️", "😂", "😮", "😢", "🙏"];
  const [picker, setPicker] = useState(null); // {x, y, idx} atau null
  const openPicker = (clientX, clientY, idx) => {
    setMenu(null);
    const w = 264, h = 52;
    const x = Math.max(8, Math.min(clientX - w / 2, window.innerWidth - w - 8));
    const y = clientY - h - 12 < 8 ? clientY + 12 : clientY - h - 12;
    setPicker({ x, y, idx });
  };
  const pilihReaksi = (emoji) => {
    if (!picker) return;
    const idx = picker.idx;
    setMessages((ms) => ms.map((mm, i) => (i === idx ? { ...mm, reaction: mm.reaction === emoji ? null : emoji } : mm)));
    setPicker(null);
  };
  const hapusReaksi = (idx) => {
    setMessages((ms) => ms.map((mm, i) => (i === idx ? { ...mm, reaction: null } : mm)));
  };

  const doSalin = async () => {
    const m = messages[menu.idx];
    setMenu(null);
    if (m) showToast((await copyText(m.text)) ? "Pesan disalin" : "Gagal menyalin");
  };
  const doBalas = () => {
    setReplyTo(messages[menu.idx]);
    setMenu(null);
  };
  /* Reaksi dari dalam menu (dipakai tombol titik tiga di HP) */
  const reaksiDariMenu = (emoji) => {
    const idx = menu.idx;
    setMessages((ms) => ms.map((mm, i) => (i === idx ? { ...mm, reaction: mm.reaction === emoji ? null : emoji } : mm)));
    setMenu(null);
  };
  /* Bagikan: lembar berbagi bawaan HP/browser; kalau tidak tersedia
     (misal http IP LAN), fallback salin teks + toast. */
  const doBagikan = async () => {
    const m = messages[menu.idx];
    setMenu(null);
    if (!m) return;
    try {
      if (navigator.share) {
        await navigator.share({ text: m.text });
        return;
      }
    } catch (err) {
      if (err && err.name === "AbortError") return;
      /* lanjut ke fallback */
    }
    showToast((await copyText(m.text)) ? "Teks disalin — tempel untuk membagikan" : "Gagal membagikan");
  };
  const doHapus = () => {
    setConfirmHapus(menu.idx);
    setMenu(null);
  };
  const hapusPesan = () => {
    setMessages((msgs) => msgs.filter((_, i) => i !== confirmHapus));
    setConfirmHapus(null);
  };

  /* Balas / Salin / Hapus langsung dari tombol di samping bubble sendiri. */
  const aksiBalas = (idx) => setReplyTo(messages[idx]);
  const aksiSalin = async (idx) => {
    const m = messages[idx];
    if (m) showToast((await copyText(m.text)) ? "Pesan disalin" : "Gagal menyalin");
  };
  const aksiHapus = (idx) => setConfirmHapus(idx);

  const bubbleProps = (idx) => ({
    onContextMenu: (e) => onContextMenu(e, idx),
    onTouchStart: (e) => onTouchStart(e, idx),
    onTouchEnd,
    onTouchMove,
    className: "select-none",
  });

  /* Titik tiga di bawah bubble — cuma di layar sentuh (HP). Di desktop
     tombol aksi muncul saat bubble di-hover, jadi titik ini disembunyikan. */
  const TombolTitik = ({ idx, className = "mt-1.5" }) => (
    <button
      onClick={(e) => { e.stopPropagation(); openMenu(e.clientX, e.clientY, idx); }}
      title="Opsi pesan"
      aria-label="Opsi pesan"
      className={`hidden [@media(hover:none)]:flex ${className} w-7 h-5 items-center justify-center text-gray-500`}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="19" cy="12" r="1.6" /></svg>
    </button>
  );

  // Membersihkan riwayat percakapan aktif di backend dan layar.
  const bersihkanChat = async () => {
    if (membersihkan) return;
    setMembersihkan(true);
    try {
      if (sessionId) {
        const headers = {};
        if (API_KEY) headers["X-API-Key"] = API_KEY;
        await fetch(`${API_URL}/api/chat/history/${encodeURIComponent(sessionId)}`, {
          method: "DELETE",
          headers,
        });
        onSessionIdChange("");
      }
      setMessages(INITIAL);
      setReplyTo(null);
      setMenu(null);
      setKonfirmasiBersihkan(false);
      setBerhasilBersihkan(true);
      setTimeout(() => setBerhasilBersihkan(false), 380);
    } finally {
      setMembersihkan(false);
    }
  };

  /* Aksi pesan ala Muse — beda per pengirim:
     - Pesan VITY: Tanggapi (reaksi emoji), Balas, menu ⋯ (Salin / Bagikan).
       Tidak ada Hapus: pesan VITY tidak bisa dihapus.
     - Pesan sendiri: Balas, Salin, Hapus langsung, tanpa titik tiga.
     Di desktop muncul saat bubble di-hover; di layar sentuh disembunyikan
     (diganti titik tiga di bawah bubble). */
  const AksiPesan = ({ idx, isUser }) => (
    <div className="flex items-center gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 [@media(hover:none)]:hidden transition-opacity">
      {!isUser && (
        <button
          onClick={(e) => openPicker(e.clientX, e.clientY, idx)}
          title="Tanggapi"
          aria-label="Tanggapi"
          className="w-8 h-8 rounded-full text-gray-500 hover:text-white hover:bg-white/10 flex items-center justify-center"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="M8 14s1.5 2 4 2 4-2 4-2" /><line x1="9" y1="9" x2="9.01" y2="9" /><line x1="15" y1="9" x2="15.01" y2="9" /></svg>
        </button>
      )}
      <button
        onClick={() => aksiBalas(idx)}
        title="Balas"
        aria-label="Balas"
        className="w-8 h-8 rounded-full text-gray-500 hover:text-white hover:bg-white/10 flex items-center justify-center"
      >
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 17 4 12 9 7" /><path d="M20 18v-2a4 4 0 0 0-4-4H4" /></svg>
      </button>
      {isUser ? (
        <>
          <button
            onClick={() => aksiSalin(idx)}
            title="Salin"
            aria-label="Salin"
            className="w-8 h-8 rounded-full text-gray-500 hover:text-white hover:bg-white/10 flex items-center justify-center"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></svg>
          </button>
          <button
            onClick={() => aksiHapus(idx)}
            title="Hapus"
            aria-label="Hapus"
            className="w-8 h-8 rounded-full text-gray-500 hover:text-red-400 hover:bg-white/10 flex items-center justify-center"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></svg>
          </button>
        </>
      ) : (
        <button
          onClick={(e) => { e.stopPropagation(); openMenu(e.clientX, e.clientY, idx); }}
          title="Lainnya"
          aria-label="Lainnya"
          className="w-8 h-8 rounded-full text-gray-500 hover:text-white hover:bg-white/10 flex items-center justify-center"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="19" cy="12" r="1.6" /></svg>
        </button>
      )}
    </div>
  );

  return (
    <div className="flex flex-col h-full w-full max-w-md md:max-w-3xl mx-auto relative">
      {/* Avatar tengah — overlay transparan (desktop), tidak ikut scroll.
          Sembunyi saat panel kanan terbuka (profil pindah ke sidebar) */}
      <div
        key={panelOpen ? "avatar-hidden" : "avatar-shown"}
        className={`pointer-events-none absolute top-0 inset-x-0 z-10 ${panelOpen ? "hidden" : "hidden md:block"}`}
      >
        <div className="relative flex justify-center pt-3">
          <button onClick={onOpenProfile} aria-label="Lihat profil VITY" className="pointer-events-auto rounded-full animate-pop-in">
            <VityAvatar size={72} state={sending ? "working" : "idle"} />
          </button>
        </div>
      </div>

      {/* Bar atas: tombol bersihkan di alur layout (bukan melayang),
          jadi tidak pernah menimpa gelembung pesan saat chat digulir. */}
      <div className="relative z-20 flex justify-end px-3 pt-3 pb-1">
        <button
          onClick={() => setKonfirmasiBersihkan(true)}
          aria-label="Bersihkan chat"
          title="Bersihkan chat"
          className={`target-besar cepat-400 flex min-h-[40px] items-center gap-2 whitespace-nowrap rounded-full border border-white/10 bg-[#141a10]/90 px-4 text-sm font-medium text-white/90 shadow-[0_8px_24px_rgba(10,15,11,0.45)] backdrop-blur transition hover:bg-[#1c211a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d8e04a] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0a0f0b] active:scale-[0.98] ${berhasilBersihkan ? "denyut-sukses" : ""}`}
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></svg>
          Bersihkan
        </button>
      </div>
      {konfirmasiBersihkan && (
        <div className="latar-meredup absolute inset-0 z-30 flex items-center justify-center bg-black/55 px-5">
          <div className="membesar-dari-tempat w-full max-w-sm rounded-[24px] bg-[#1c211a] p-6 text-white shadow-2xl">
            <h2 className="text-lg font-semibold">Bersihkan chat ini?</h2>
            <p className="mt-2 text-sm leading-relaxed text-white/60">
              Riwayat percakapan aktif akan dihapus dari layar dan backend. Tindakan ini tidak bisa dibatalkan.
            </p>
            <div className="mt-6 flex gap-3">
              <button
                onClick={() => setKonfirmasiBersihkan(false)}
                className="target-besar cepat-400 min-h-[48px] flex-1 rounded-full bg-white/10 px-4 font-medium transition hover:bg-white/20"
              >
                Batal
              </button>
              <button
                onClick={bersihkanChat}
                disabled={membersihkan}
                className="target-besar cepat-400 min-h-[48px] flex-1 rounded-full bg-[#d8e04a] px-4 font-semibold text-[#141a08] transition hover:brightness-105 disabled:opacity-60"
              >
                {membersihkan ? "Membersihkan…" : "Bersihkan"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Area chat — dibungkus wadah relatif supaya tombol "Ke bawah"
          bisa mengambang di atas input bar tanpa menggeser layout;
          wadahnya mengambil sisa tinggi (min-h-0 agar scroll bekerja),
          area scroll-nya mengisi penuh wadah itu. */}
      <div className="relative flex-1 min-h-0">
      <div ref={areaChatRef} onScroll={tanganiScrollChat} className="gulir-memantul h-full overflow-y-auto no-scrollbar px-4 pt-14 pb-4 space-y-4" onClick={() => setMenu(null)}>
        {messages.map((m, idx) => {
          /* Chip pemisah hari: muncul hanya saat harinya ganti dari pesan
             sebelumnya — bukan jam di tiap pesan. */
          const prev = messages[idx - 1];
          const gantiHari = m.waktu && (!prev || !prev.waktu || !hariYangSama(m.waktu, prev.waktu));
          return (
            <React.Fragment key={idx}>
              {gantiHari && (
                <div className="flex justify-center">
                  <div className="px-3 py-1 rounded-full bg-card2 text-[12px] text-gray-400">
                    {labelPemisahHari(m.waktu)}
                  </div>
                </div>
              )}
              {m.role === "user" ? (
            <div key={idx} className="flex justify-end group">
              <div className="flex flex-col items-end gap-1.5">
                {/* Lampiran di luar bubble biru (kayak di Muse): gambar tampil
                    polos tanpa latar, file jadi kartu sendiri — ketuk buat buka. */}
                {m.lampiran && m.lampiran.dataUrl && m.lampiran.tipe === "gambar" && (
                  <img
                    {...bubbleProps(idx)}
                    src={m.lampiran.dataUrl}
                    alt={m.lampiran.nama}
                    onClick={() => bukaGambarChat(m.lampiran)}
                    className="max-w-[260px] max-h-[260px] w-auto h-auto rounded-2xl object-cover cursor-pointer select-none"
                  />
                )}
                {m.lampiran && !(m.lampiran.dataUrl && m.lampiran.tipe === "gambar") && (
                  <button
                    onClick={() => bukaLampiranChat(m.lampiran)}
                    className="flex items-center gap-2.5 bg-card2 rounded-2xl px-3 py-2.5 text-left"
                  >
                    <span className="text-xl shrink-0">📄</span>
                    <span className="min-w-0">
                      <span className="block text-[14px] font-medium truncate max-w-[200px] text-white">{m.lampiran.nama}</span>
                      <span className="block text-[12px] text-gray-400">{m.lampiran.ukuran}</span>
                    </span>
                  </button>
                )}
                {m.replyTo && !m.text && (
                  <div className="rounded-xl bg-card2 px-3 py-1.5 text-left max-w-[85%]">
                    <div className="text-[12px] font-medium text-gray-300">
                      {m.replyTo.role === "asisten" ? namaAsisten : "Kamu"}
                    </div>
                    <div className="text-[13px] text-gray-400 line-clamp-2 whitespace-pre-wrap break-words">
                      {m.replyTo.text}
                    </div>
                  </div>
                )}
                {m.text && (
                  <div className="flex items-center gap-1">
                    <AksiPesan idx={idx} isUser />
                    <div
                      {...bubbleProps(idx)}
                      className="bg-accent text-[var(--vity-on-accent,white)] rounded-3xl rounded-br-lg px-5 py-3 max-w-[85%] text-[17px] whitespace-pre-wrap select-none cursor-pointer"
                    >
                      {m.replyTo && (
                        <div className="mb-1.5 rounded-xl bg-black/20 px-3 py-1.5 text-left">
                          <div className="text-[12px] font-medium text-white/80">
                            {m.replyTo.role === "asisten" ? namaAsisten : "Kamu"}
                          </div>
                          <div className="text-[13px] text-white/70 line-clamp-2 whitespace-pre-wrap break-words">
                            {m.replyTo.text}
                          </div>
                        </div>
                      )}
                      {m.text}
                    </div>
                  </div>
                )}
                <TombolTitik idx={idx} className="mt-0" />
              </div>
            </div>
          ) : (
            <div key={idx} className="flex justify-start group">
              <div className="flex flex-col items-start">
                <div className="flex items-center gap-1">
                  <div
                    {...bubbleProps(idx)}
                    className="relative bg-card text-white rounded-3xl rounded-bl-lg px-5 py-4 max-w-[92%] text-[17px] leading-relaxed select-none cursor-pointer break-words"
                  >
                    {/* Jawaban asisten dirender sebagai markdown (tebal,
                        daftar, tautan, tabel) — bukan teks mentah
                        bertanda ** seperti sebelumnya (issue #44). */}
                    {renderMarkdown(m.text)}
                    {/* Penanda rute mode otomatis: jawaban ini dicarikan
                        backend sendiri ke web/dokumen tanpa chip menyala. */}
                    {m.ruteOtomatis && (
                      <div className="mt-2 text-[12px] text-gray-500">
                        {m.ruteOtomatis === "web" ? "dari pencarian web" : "dari dokumen"}
                      </div>
                    )}
                    {/* Sumber jawaban RAG: nama berkas + skor relevansi,
                        supaya jawaban bisa dilacak ke dokumennya. */}
                    {m.sumberDokumen && m.sumberDokumen.length > 0 && (
                      <div className="mt-3 pt-2.5 border-t border-white/10 text-[13px] text-gray-400">
                        <div className="font-medium text-gray-300 mb-1">Sumber dokumen:</div>
                        {m.sumberDokumen.map((s, i) => (
                          <div key={i} className="truncate">
                            {i + 1}. {s.sumber} (skor {Number(s.skor).toFixed(3)})
                          </div>
                        ))}
                      </div>
                    )}
                    {/* Sumber jawaban web: judul sebagai tautan + alamatnya,
                        supaya jawaban bisa dilacak ke halaman asalnya. Hanya
                        alamat http/https yang dirender sebagai tautan. */}
                    {m.sumberWeb && m.sumberWeb.length > 0 && (
                      <div className="mt-3 pt-2.5 border-t border-white/10 text-[13px] text-gray-400">
                        <div className="font-medium text-gray-300 mb-1">Sumber web:</div>
                        {m.sumberWeb.map((s, i) => (
                          <div key={i} className="mb-1.5">
                            <div className="truncate">
                              {i + 1}.{" "}
                              {urlWebAman(s.url) ? (
                                <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-gray-200 underline decoration-white/30 underline-offset-2 hover:decoration-white">
                                  {s.title || s.url}
                                </a>
                              ) : (
                                <span>{s.title || s.url}</span>
                              )}
                            </div>
                            <div className="truncate text-[12px] text-gray-500">{s.url}</div>
                          </div>
                        ))}
                      </div>
                    )}
                    {m.reaction && (
                      <button
                        onClick={() => hapusReaksi(idx)}
                        title="Hapus reaksi"
                        className="absolute -bottom-3 left-3 rounded-full bg-card2 border border-white/10 px-2 py-0.5 text-[13px] leading-none shadow"
                      >
                        {m.reaction}
                      </button>
                    )}
                  </div>
                  <AksiPesan idx={idx} />
                </div>
                <TombolTitik idx={idx} className={m.reaction ? "mt-4" : "mt-1.5"} />
              </div>
            </div>
              )}
            </React.Fragment>
          );
        })}

        {/* Indikator progress: avatar mini lompat-lompat + titik mengetik */}
        {sending && (
          <div className="flex justify-start items-end gap-2">
            <VityAvatar size={34} label={false} state="working" />
            <div className="bg-card rounded-3xl rounded-bl-lg px-5 py-4 flex items-center gap-1.5">
              <span className="typing-dot w-2 h-2 rounded-full bg-gray-300 inline-block" />
              <span className="typing-dot typing-dot-2 w-2 h-2 rounded-full bg-gray-300 inline-block" />
              <span className="typing-dot typing-dot-3 w-2 h-2 rounded-full bg-gray-300 inline-block" />
            </div>
          </div>
        )}

      </div>

      {/* Tombol "Ke bawah": muncul hanya bila pengguna jauh dari dasar
          (> 200px), misalnya sedang membaca riwayat saat jawaban baru
          masuk. Mengambang di pojok kanan bawah area chat, tepat di
          atas input bar, tanpa mengambil ruang layout. */}
      {tampilTombolBawah && (
        <button
          onClick={() => gulirKeBawah("smooth")}
          aria-label="Gulir ke pesan terbaru"
          title="Ke bawah"
          className="absolute bottom-3 right-4 z-20 flex items-center gap-1.5 rounded-full bg-card2 border border-white/10 shadow-xl px-3.5 py-2 text-[13px] text-gray-200 hover:bg-white/10 transition-colors"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9" /></svg>
          Ke bawah
        </button>
      )}
      </div>

      {/* Menu ⋯ / konteks pesan — isi beda per pengirim:
          VITY = reaksi + Balas / Salin / Bagikan, pesan sendiri = Balas / Salin / Hapus.
          Di HP menu ini dibuka dari titik tiga di bawah bubble (satu-satunya
          tombol aksi yang terlihat di layar sentuh). */}
      {menu && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setMenu(null)} />
          <div
            className="fixed z-50 w-[220px] bg-card2 rounded-2xl py-2 shadow-2xl border border-white/10"
            style={{ left: menu.x, top: menu.y }}
          >
            <div className="px-4 py-1.5 text-[12px] text-gray-500">Hari ini jam {new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}</div>
            {messages[menu.idx]?.role === "asisten" && (
              <div className="flex items-center gap-1 px-2 pt-1 pb-2">
                {EMOJI_REAKSI.map((e) => (
                  <button
                    key={e}
                    onClick={() => reaksiDariMenu(e)}
                    className="w-7 h-7 rounded-full text-[17px] hover:bg-white/10 flex items-center justify-center"
                  >
                    {e}
                  </button>
                ))}
              </div>
            )}
            <button onClick={doBalas} className="w-full flex items-center gap-3 px-4 py-2.5 text-[15px] text-white hover:bg-white/10">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 17 4 12 9 7" /><path d="M20 18v-2a4 4 0 0 0-4-4H4" /></svg>
              Balas
            </button>
            <button onClick={doSalin} className="w-full flex items-center gap-3 px-4 py-2.5 text-[15px] text-white hover:bg-white/10">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></svg>
              Salin
            </button>
            {messages[menu.idx]?.role === "asisten" && (
              <button onClick={doBagikan} className="w-full flex items-center gap-3 px-4 py-2.5 text-[15px] text-white hover:bg-white/10">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><line x1="8.59" y1="13.51" x2="15.42" y2="17.49" /><line x1="15.41" y1="6.51" x2="8.59" y2="10.49" /></svg>
                Bagikan
              </button>
            )}
            {messages[menu.idx]?.role === "user" && (
              <button onClick={doHapus} className="w-full flex items-center gap-3 px-4 py-2.5 text-[15px] text-red-400 hover:bg-white/10">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></svg>
                Hapus
              </button>
            )}
          </div>
        </>
      )}

      {/* Picker reaksi emoji */}
      {picker && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setPicker(null)} />
          <div
            className="fixed z-50 flex items-center gap-1 rounded-full bg-card2 border border-white/10 px-2 py-1.5 shadow-2xl"
            style={{ left: picker.x, top: picker.y }}
          >
            {EMOJI_REAKSI.map((e) => (
              <button
                key={e}
                onClick={() => pilihReaksi(e)}
                className="w-9 h-9 rounded-full text-[20px] hover:bg-white/10 flex items-center justify-center"
              >
                {e}
              </button>
            ))}
          </div>
        </>
      )}

      {/* Konfirmasi hapus pesan */}
      {confirmHapus !== null && messages[confirmHapus] && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-6"
          onClick={() => setConfirmHapus(null)}
        >
          <div
            className="bg-card2 rounded-3xl p-5 w-full max-w-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-[17px] font-medium">Hapus pesan?</div>
            <p className="text-gray-400 text-[15px] mt-2 leading-relaxed line-clamp-3">
              {messages[confirmHapus].text}
            </p>
            <div className="flex gap-3 mt-5">
              <button
                onClick={() => setConfirmHapus(null)}
                className="flex-1 py-2.5 rounded-full bg-white/10 text-white text-[15px]"
              >
                Batal
              </button>
              <button
                onClick={hapusPesan}
                className="flex-1 py-2.5 rounded-full bg-danger text-white text-[15px]"
              >
                Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Umpan balik salin/bagikan (toast singkat) */}
      {toast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 bg-white text-black text-[14px] px-4 py-2 rounded-full shadow-xl whitespace-nowrap">
          {toast}
        </div>
      )}

      {/* Input bar — flex child di bawah area chat (tidak ikut scroll).
          Dulu fixed bottom-16: saat toolbar browser HP muncul/hilang atau
          keyboard buka-tutup, posisinya melayang terpisah dari tab bar
          (ruang kosong di bawah) — halaman terasa ngangkat. Sekarang
          menempel langsung di atas tab bar, ikut alur flex. */}
      <div className="shrink-0 px-4 pb-3 pt-2 md:pb-6">
        {replyTo && (
          <div className="mb-2 mx-1 flex items-center gap-3 bg-card2 rounded-2xl px-4 py-2.5 border-l-4 border-accent">
            <div className="flex-1 min-w-0">
              <div className="text-[12px] text-accent font-medium">Membalas pesan</div>
              <div className="text-[13px] text-gray-400 truncate">{replyTo.text}</div>
            </div>
            <button onClick={() => setReplyTo(null)} className="text-gray-500 hover:text-white text-xl leading-none" aria-label="Batalkan balasan">×</button>
          </div>
        )}
        {lampiranSiap.length > 0 && (
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-2 mx-1">
            {lampiranSiap.map((l, i) => (
              <div key={`${l.nama}-${i}`} className="relative shrink-0">
                {l.dataUrl && l.tipe === "gambar" ? (
                  <img src={l.dataUrl} alt={l.nama} className="w-16 h-16 rounded-xl object-cover" />
                ) : (
                  <div className="flex items-center gap-2 bg-card2 rounded-xl px-3 h-16 max-w-[220px]">
                    <span className="text-xl shrink-0">📄</span>
                    <span className="min-w-0">
                      <span className="block text-[13px] font-medium truncate">{l.nama}</span>
                      <span className="block text-[12px] text-gray-400">{l.ukuran}</span>
                    </span>
                  </div>
                )}
                <button
                  onClick={() => hapusLampiranSiap(i)}
                  className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-black/80 border border-white/20 text-white text-[13px] leading-none flex items-center justify-center"
                  aria-label="Hapus lampiran"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}
        {/* Chip mode Tanya dokumen + status dokumen termuat, dan indikator
            saat dokumen sedang diunggah/diindeks (OCR PDF pindai bisa lama). */}
        <div className="flex items-center gap-2 mx-1 pb-2 flex-wrap">
          <button
            onClick={alihModeDokumen}
            aria-pressed={modeDokumen}
            title="Bertanya berdasarkan dokumen yang termuat"
            className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] border transition-colors ${modeDokumen ? "bg-accent text-[var(--vity-on-accent,white)] border-transparent" : "bg-card2 text-gray-300 border-white/10 hover:bg-white/10"}`}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" /></svg>
            Tanya dokumen{statusDokumen ? ` (${statusDokumen.jumlah_dokumen})` : ""}
          </button>
          {/* Chip mode Cari web (Tavily): saling eksklusif dengan chip
              Tanya dokumen — menyalakan satu mematikan yang lain. */}
          <button
            onClick={alihModeWeb}
            aria-pressed={modeWeb}
            title="Bertanya berdasarkan hasil pencarian web"
            className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] border transition-colors ${modeWeb ? "bg-accent text-[var(--vity-on-accent,white)] border-transparent" : "bg-card2 text-gray-300 border-white/10 hover:bg-white/10"}`}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><path d="M2 12h20" /><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" /></svg>
            Cari web
          </button>
          {statusDokumen && statusDokumen.dokumen.length > 0 && (
            <span className="text-[12px] text-gray-500 truncate max-w-[55%]">
              {statusDokumen.dokumen.join(", ")}
            </span>
          )}
          {unggahDokumenProses && (
            <span className="flex items-center gap-2 text-[13px] text-gray-300">
              <span className="w-3.5 h-3.5 rounded-full border-2 border-white/20 border-t-white animate-spin inline-block" />
              Mengunggah &amp; mengindeks {unggahDokumenProses}… PDF hasil pindai bisa memakan waktu.
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 bg-card md:bg-transparent md:border md:border-white/15 rounded-full pl-2 pr-2 py-2">
          <button
            onClick={() => fileInputRef.current?.click()}
            className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center text-gray-300 shrink-0"
            aria-label="Unggah file"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>
          </button>
          <input ref={fileInputRef} type="file" multiple className="hidden" onChange={pilihFile} />
          {/* Tombol unggah dokumen RAG: beda dari tombol + (lampiran chat) —
              berkas ini dikirim ke backend untuk diindeks dan ditanyakan. */}
          <button
            onClick={() => dokumenInputRef.current?.click()}
            disabled={!!unggahDokumenProses}
            className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center text-gray-300 shrink-0 disabled:opacity-50"
            aria-label="Unggah dokumen untuk ditanyakan"
            title="Unggah dokumen (.txt, .md, .pdf, .docx) untuk ditanyakan"
          >
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" /></svg>
          </button>
          <input ref={dokumenInputRef} type="file" accept=".txt,.md,.pdf,.docx" className="hidden" onChange={pilihDokumenRag} />
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && send()}
            placeholder={modeWeb ? "Cari di web…" : modeDokumen ? "Tanya isi dokumen…" : "Mau aku bantu yang mana?"}
            className="flex-1 bg-transparent outline-none text-[16px] placeholder-gray-500 text-white"
          />
          <button
            onClick={send}
            disabled={sending}
            className="w-11 h-11 rounded-full bg-accent text-[var(--vity-on-accent,white)] flex items-center justify-center shrink-0 disabled:opacity-50"
            aria-label="Kirim"
          >
            {I.send}
          </button>
        </div>
      </div>
      {idxGambar !== null && gambarPesan[idxGambar] && (
        <Lightbox
          items={gambarPesan}
          index={idxGambar}
          onIndex={setIdxGambar}
          onClose={() => setIdxGambar(null)}
          onDelete={() => {
            const item = gambarPesan[idxGambar];
            if (!item) return;
            if (!window.confirm("Hapus gambar ini dari chat?")) return;
            setMessages((msgs) => msgs.filter((m) => !(m.lampiran && m.lampiran.id === item.id)));
          }}
        />
      )}
      {pdfDibuka && (
        <PdfViewer url={pdfDibuka.url} nama={pdfDibuka.nama} onClose={() => setPdfDibuka(null)} />
      )}
    </div>
  );
}
