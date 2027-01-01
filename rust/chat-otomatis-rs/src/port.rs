//! Port Rust `tentukan_rute` dari `app/services/chat_otomatis.py`.
//! Pola regex disalin persis dari Python (termasuk dua pola rujukan
//! dokumen dari `app/services/rag.py`) agar keputusan rutenya sama.

#![forbid(unsafe_code)]

use regex::Regex;
use std::sync::OnceLock;

// Mengompilasi satu pola regex sekali saja lalu memakainya ulang.
fn pola(pola: &'static str, simpan: &'static OnceLock<Regex>) -> &'static Regex {
    simpan.get_or_init(|| Regex::new(pola).expect("pola regex rute chat harus valid"))
}

// Pola permintaan eksplisit mencari di internet.
fn pola_web_eksplisit() -> &'static Regex {
    static P: OnceLock<Regex> = OnceLock::new();
    pola(
        r"(?i)\b(cari(kan)?|cek|lihat|search|browsing|googling)\b[^.?!]{0,30}\b(internet|web|google|online)\b",
        &P,
    )
}

// Pola penanda waktu data berubah.
fn pola_waktu_berubah() -> &'static Regex {
    static P: OnceLock<Regex> = OnceLock::new();
    pola(
        r"(?i)\b(hari ini|kemarin|besok|lusa|tadi malam|semalam|terbaru|terkini|saat ini|minggu ini|bulan ini|tahun ini|sekarang)\b",
        &P,
    )
}

// Pola kata tanya atau topik faktual pendamping penanda waktu.
fn pola_kata_tanya() -> &'static Regex {
    static P: OnceLock<Regex> = OnceLock::new();
    pola(
        r"(?i)\b(apa|berapa|bagaimana|gimana|siapa|kapan|di ?mana|cek|info|kabar|jadwal|cuaca|harga|berita|skor|kurs)\b|\?",
        &P,
    )
}

// Pola topik yang jawabannya berubah dari waktu ke waktu.
fn pola_web_topik() -> &'static Regex {
    static P: OnceLock<Regex> = OnceLock::new();
    pola(
        r"(?i)\bcuaca\b|\bprakiraan cuaca\b|\bberita\b|\bkurs\b|\bnilai tukar\b|\bberapa harga\b|\bharga\b[^.?!]{0,40}\b(berapa|terbaru|sekarang|hari ini|pasaran|naik|turun)\b|\bskor (pertandingan|akhir)\b|\bhasil pertandingan\b|\bklasemen\b|\b(bitcoin|ethereum|kripto|crypto)\b[^.?!]{0,30}\b(harga|berapa)\b|\bharga\b[^.?!]{0,30}\b(bitcoin|ethereum|kripto|crypto|saham|emas|bbm)\b|\bgempa\b[^.?!]{0,30}\b(terbaru|hari ini|kemarin|magnitudo|di ?mana)\b|\bsiapa (presiden|wapres|wakil presiden|menteri|gubernur|bupati|wali ?kota)\b",
        &P,
    )
}

// Pola rujukan dokumen sedang, misalnya "menurut laporan".
fn pola_dokumen() -> &'static Regex {
    static P: OnceLock<Regex> = OnceLock::new();
    pola(
        r"(?i)\b(menurut|berdasarkan|dari|di dalam|dalam|pada)\s+(dokumen|laporan|berkas|file)\b|\b(dokumen|laporan|berkas|file)\s+(yang\s+)?(ku|saya|aku)?\s*(unggah|upload)\w*|\bunggahan\b|\bisi\s+(laporan|dokumen|berkas|file)\b",
        &P,
    )
}

// Pola pertanyaan lanjutan sesudah unggah dokumen.
fn pola_lanjutan_dokumen() -> &'static Regex {
    static P: OnceLock<Regex> = OnceLock::new();
    pola(
        r"(?i)\b(kesimpulan|ringkasan)(nya)?\b|\b(bab|halaman)\b",
        &P,
    )
}

// Pola pertanyaan penjelasan konsep umum.
fn pola_edukasi() -> &'static Regex {
    static P: OnceLock<Regex> = OnceLock::new();
    pola(
        r"(?i)^\s*(jelaskan|apa itu|apa yang dimaksud|pengertian|definisi|sejarah|bagaimana cara|kenapa|mengapa|sebutkan|buatkan? contoh|hitung|berapa hasil)\b",
        &P,
    )
}

// Pola rujukan dokumen kuat dari rag.py, misalnya "dokumen ini".
fn pola_rujukan_dokumen() -> &'static Regex {
    static P: OnceLock<Regex> = OnceLock::new();
    pola(
        r"(?i)\b(dokumen|file|berkas|laporan) ini\b|\bisi (dokumen|file|berkas|laporan)( ini)?\b|\b(ringkas(an)?|rangkum(an)?) (dokumen|file|berkas|laporan)( ini)?\b",
        &P,
    )
}

// Pola rujukan isi sangat pendek sesudah unggah dari rag.py.
fn pola_rujukan_isi_terakhir() -> &'static Regex {
    static P: OnceLock<Regex> = OnceLock::new();
    pola(
        r"(?i)\bisi\s*nya\b|\bisi apa saja\b|^\s*isi\s*[?.!]*\s*$|^\s*(ringkas|rangkum)(kan)?( saja)?\s*[?.!]*\s*$",
        &P,
    )
}

// Menormalkan teks: huruf kecil, pemisah nama berkas jadi spasi, spasi dirapikan.
fn normalkan(teks: &str) -> String {
    static PEMISAH: OnceLock<Regex> = OnceLock::new();
    static SPASI: OnceLock<Regex> = OnceLock::new();
    let kecil = teks.to_lowercase();
    let diganti = pola(r"[-_.]+", &PEMISAH).replace_all(&kecil, " ");
    pola(r"\s+", &SPASI)
        .replace_all(&diganti, " ")
        .trim()
        .to_string()
}

// True bila pertanyaan menyebut nama dokumen terindeks atau dua kata khasnya.
fn menyebut_dokumen(pertanyaan: &str, nama_dokumen: &[String]) -> bool {
    const KATA_UMUM: [&str; 10] = [
        "dokumen", "laporan", "file", "berkas", "kelompok", "final", "revisi", "baru", "data",
        "hasil",
    ];
    // "tugas" ikut daftar umum Python; dipisah agar array di atas tetap ringkas.
    let tanya = normalkan(pertanyaan);
    static EKSTENSI: OnceLock<Regex> = OnceLock::new();
    for nama in nama_dokumen {
        let tanpa_ekstensi = pola(r"(?i)\.(pdf|txt|md|docx)$", &EKSTENSI).replace(nama, "");
        let batang = normalkan(&tanpa_ekstensi);
        if !batang.is_empty() && tanya.contains(&batang) {
            return true;
        }
        let mut cocok = 0usize;
        for kata in batang.split_whitespace() {
            if kata.chars().count() < 4 || KATA_UMUM.contains(&kata) || kata == "tugas" {
                continue;
            }
            // Cek batas kata manual, sama seperti regex \bkata\b tanpa
            // mengompilasi regex baru untuk tiap kata khas.
            let mut mulai = 0usize;
            while let Some(posisi) = tanya[mulai..].find(kata) {
                let awal = mulai + posisi;
                let akhir = awal + kata.len();
                let sebelum_ok = tanya[..awal]
                    .chars()
                    .next_back()
                    .is_none_or(|c| !(c.is_alphanumeric() || c == '_'));
                let sesudah_ok = tanya[akhir..]
                    .chars()
                    .next()
                    .is_none_or(|c| !(c.is_alphanumeric() || c == '_'));
                if sebelum_ok && sesudah_ok {
                    cocok += 1;
                    break;
                }
                mulai = akhir;
            }
        }
        if cocok >= 2 {
            return true;
        }
    }
    false
}

/// Port of `tentukan_rute` (`app/services/chat_otomatis.py:149`).
pub fn tentukan_rute(
    pertanyaan: String,
    nama_dokumen: Option<Vec<String>>,
    dokumen_terakhir: Option<String>,
) -> Result<String, String> {
    let teks = pertanyaan.trim();
    let nama_dokumen = nama_dokumen.unwrap_or_default();
    let ada_dokumen = !nama_dokumen.is_empty() || dokumen_terakhir.is_some();
    let edukasi = pola_edukasi().is_match(teks);
    let waktu_berubah = pola_waktu_berubah().is_match(teks) && pola_kata_tanya().is_match(teks);

    // Permintaan eksplisit mencari di internet selalu menang.
    if pola_web_eksplisit().is_match(teks) {
        return Ok("web".to_string());
    }

    // Rujukan dokumen kuat: "dokumen ini" atau nama berkas terindeks.
    let menyebut_berkas = menyebut_dokumen(teks, &nama_dokumen);
    let rujukan_kuat = pola_rujukan_dokumen().is_match(teks) || menyebut_berkas;
    if ada_dokumen
        && rujukan_kuat
        && (menyebut_berkas || !edukasi || teks.to_lowercase().contains(" ini"))
    {
        return Ok("dokumen".to_string());
    }

    // Rujukan isi pendek hanya berlaku bila ada unggahan terakhir.
    if dokumen_terakhir.is_some() && pola_rujukan_isi_terakhir().is_match(teks) {
        return Ok("dokumen".to_string());
    }

    // Penjelasan konsep umum tanpa penanda waktu: chat biasa.
    if edukasi && !waktu_berubah {
        return Ok("chat".to_string());
    }

    // Rujukan dokumen sedang menang atas sinyal web.
    if ada_dokumen && pola_dokumen().is_match(teks) {
        return Ok("dokumen".to_string());
    }

    // Data terbaru atau topik yang berubah: pencarian web.
    if waktu_berubah || pola_web_topik().is_match(teks) {
        return Ok("web".to_string());
    }

    // Pertanyaan lanjutan sesudah unggah dokumen.
    if dokumen_terakhir.is_some() && pola_lanjutan_dokumen().is_match(teks) {
        return Ok("dokumen".to_string());
    }

    Ok("chat".to_string())
}
