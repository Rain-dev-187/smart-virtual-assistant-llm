/* Perender markdown ringan untuk jawaban asisten (issue #44).
   Sebelumnya teks jawaban ditampilkan mentah, jadi tanda **, #, dan
   daftar tampil apa adanya. Perender ini mengubah markdown dasar —
   judul, tebal, miring, kode sebaris, tautan, daftar, garis pemisah,
   dan tabel sederhana — menjadi elemen React. Sengaja tanpa pustaka
   baru dan tanpa dangerouslySetInnerHTML: semua teks masuk sebagai
   simpul teks React, jadi HTML dari jawaban LLM tidak pernah
   dijalankan. Tautan hanya dirender bila alamatnya http/https. */

import React from "react";

// Memecah teks sebaris menjadi elemen React: **tebal**, *miring*,
// `kode`, dan [teks](alamat). Pola yang tidak cocok dibiarkan
// sebagai teks biasa.
function renderSebaris(teks, kunciAwal) {
  const pola =
    /(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`\n]+`|\[[^\]]+\]\(https?:\/\/[^)\s]+\))/g;
  const bagian = String(teks).split(pola);
  return bagian.map((potong, i) => {
    const kunci = `${kunciAwal}-${i}`;
    if (potong.startsWith("**") && potong.endsWith("**") && potong.length > 4) {
      return <strong key={kunci}>{potong.slice(2, -2)}</strong>;
    }
    if (potong.startsWith("*") && potong.endsWith("*") && potong.length > 2) {
      return <em key={kunci}>{potong.slice(1, -1)}</em>;
    }
    if (potong.startsWith("`") && potong.endsWith("`") && potong.length > 2) {
      return (
        <code key={kunci} className="bg-white/10 rounded px-1 py-0.5 text-[0.9em]">
          {potong.slice(1, -1)}
        </code>
      );
    }
    const tautan = potong.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);
    if (tautan) {
      return (
        <a
          key={kunci}
          href={tautan[2]}
          target="_blank"
          rel="noopener noreferrer"
          className="underline decoration-white/40 underline-offset-2 hover:decoration-white break-all"
        >
          {tautan[1]}
        </a>
      );
    }
    return <React.Fragment key={kunci}>{potong}</React.Fragment>;
  });
}

// Memecah satu baris tabel markdown "| a | b |" menjadi sel-selnya,
// tanpa sel kosong di ujung kiri/kanan.
function selTabel(baris) {
  return baris
    .trim()
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((sel) => sel.trim());
}

// True bila baris adalah pemisah tabel markdown, mis. "|---|---|".
function barisPemisahTabel(baris) {
  return /^\|?[\s:|-]+\|?$/.test(baris.trim()) && baris.includes("-");
}

// Merender teks markdown menjadi daftar elemen blok React: judul
// (# sampai ###), garis pemisah (---), daftar berbutir/bernomor,
// tabel sederhana, dan paragraf. Baris kosong memisahkan paragraf.
export function renderMarkdown(teks) {
  const baris = String(teks || "").split("\n");
  const blok = [];
  let i = 0;
  while (i < baris.length) {
    const b = baris[i];
    const kunci = `blok-${i}`;
    if (!b.trim()) {
      i += 1;
      continue;
    }
    // Tabel: baris berisi | diikuti baris pemisah |---|.
    if (b.includes("|") && i + 1 < baris.length && barisPemisahTabel(baris[i + 1])) {
      const kepala = selTabel(b);
      const isiBaris = [];
      i += 2;
      while (i < baris.length && baris[i].includes("|") && baris[i].trim()) {
        isiBaris.push(selTabel(baris[i]));
        i += 1;
      }
      blok.push(
        <div key={kunci} className="overflow-x-auto my-2">
          <table className="border-collapse text-[15px]">
            <thead>
              <tr>
                {kepala.map((sel, j) => (
                  <th key={j} className="border border-white/15 px-2.5 py-1.5 text-left font-semibold">
                    {renderSebaris(sel, `${kunci}-k${j}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {isiBaris.map((selBaris, r) => (
                <tr key={r}>
                  {selBaris.map((sel, j) => (
                    <td key={j} className="border border-white/15 px-2.5 py-1.5 align-top">
                      {renderSebaris(sel, `${kunci}-${r}-${j}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }
    // Judul markdown.
    const judul = b.match(/^(#{1,3})\s+(.*)$/);
    if (judul) {
      const kelas =
        judul[1].length === 1
          ? "text-[19px] font-bold mt-3 mb-1.5"
          : judul[1].length === 2
            ? "text-[18px] font-bold mt-3 mb-1.5"
            : "text-[17px] font-semibold mt-2.5 mb-1";
      blok.push(
        <div key={kunci} className={kelas}>
          {renderSebaris(judul[2], kunci)}
        </div>
      );
      i += 1;
      continue;
    }
    // Garis pemisah mendatar.
    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(b)) {
      blok.push(<hr key={kunci} className="border-white/15 my-3" />);
      i += 1;
      continue;
    }
    // Daftar berbutir (-, *, •) yang berurutan digabung satu <ul>.
    if (/^\s*[-*•]\s+/.test(b)) {
      const butir = [];
      while (i < baris.length && /^\s*[-*•]\s+/.test(baris[i])) {
        butir.push(baris[i].replace(/^\s*[-*•]\s+/, ""));
        i += 1;
      }
      blok.push(
        <ul key={kunci} className="list-disc pl-6 my-1.5 space-y-1">
          {butir.map((isi, j) => (
            <li key={j}>{renderSebaris(isi, `${kunci}-${j}`)}</li>
          ))}
        </ul>
      );
      continue;
    }
    // Daftar bernomor (1. 2. ...) yang berurutan digabung satu <ol>.
    // Nomor awal dipertahankan, karena butir yang dipisah paragraf
    // membentuk <ol> sendiri dan tanpa ini semuanya mulai dari 1.
    if (/^\s*\d+[.)]\s+/.test(b)) {
      const nomorAwal = parseInt(b.match(/^\s*(\d+)[.)]\s+/)[1], 10);
      const butir = [];
      while (i < baris.length && /^\s*\d+[.)]\s+/.test(baris[i])) {
        butir.push(baris[i].replace(/^\s*\d+[.)]\s+/, ""));
        i += 1;
      }
      blok.push(
        <ol key={kunci} start={nomorAwal} className="list-decimal pl-6 my-1.5 space-y-1">
          {butir.map((isi, j) => (
            <li key={j}>{renderSebaris(isi, `${kunci}-${j}`)}</li>
          ))}
        </ol>
      );
      continue;
    }
    // Paragraf biasa: gabung baris berurutan sampai baris kosong atau
    // awal blok lain, pisahkan antarbaris dengan <br />.
    const paragraf = [b];
    i += 1;
    while (
      i < baris.length &&
      baris[i].trim() &&
      !/^(#{1,3})\s+/.test(baris[i]) &&
      !/^\s*[-*•]\s+/.test(baris[i]) &&
      !/^\s*\d+[.)]\s+/.test(baris[i]) &&
      !/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(baris[i])
    ) {
      paragraf.push(baris[i]);
      i += 1;
    }
    blok.push(
      <p key={kunci} className="my-1.5 first:mt-0 last:mb-0">
        {paragraf.map((isi, j) => (
          <React.Fragment key={j}>
            {j > 0 && <br />}
            {renderSebaris(isi, `${kunci}-${j}`)}
          </React.Fragment>
        ))}
      </p>
    );
  }
  return blok;
}
