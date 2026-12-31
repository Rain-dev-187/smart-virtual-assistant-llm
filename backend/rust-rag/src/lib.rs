//! Pencarian dokumen RAG VITY dalam Rust, dipanggil dari Python
//! lewat PyO3. Rumus TF-IDF dan aturan chunking-nya persis sama
//! dengan versi Python di app/services/rag.py, jadi hasil pencarian
//! tidak berubah; yang berubah hanya kecepatannya. Bila modul ini
//! tidak terpasang, backend otomatis memakai versi Python.

use pyo3::prelude::*;
use std::collections::HashMap;

// Memecah teks menjadi kata huruf kecil [a-z0-9]+, sama seperti
// tokenisasi() di Python: huruf di luar ASCII menjadi pemisah.
fn tokenisasi(teks: &str) -> Vec<String> {
    let mut hasil: Vec<String> = Vec::new();
    let mut kata = String::new();
    for huruf in teks.to_lowercase().chars() {
        if huruf.is_ascii_lowercase() || huruf.is_ascii_digit() {
            kata.push(huruf);
        } else if !kata.is_empty() {
            hasil.push(std::mem::take(&mut kata));
        }
    }
    if !kata.is_empty() {
        hasil.push(kata);
    }
    hasil
}

// Menghitung vektor TF-IDF ternormalisasi dari token yang sudah
// diubah jadi nomor kata (id), memakai nilai IDF per id. Hasilnya
// daftar (id, bobot) terurut id, sama isinya dengan dict di Python.
fn vektor_tfidf(token_id: &[u32], idf: &[f64]) -> Vec<(u32, f64)> {
    if token_id.is_empty() {
        return Vec::new();
    }
    let mut terurut: Vec<u32> = token_id.to_vec();
    terurut.sort_unstable();
    let total = token_id.len() as f64;
    let mut vektor: Vec<(u32, f64)> = Vec::new();
    let mut i = 0;
    while i < terurut.len() {
        let mut j = i + 1;
        while j < terurut.len() && terurut[j] == terurut[i] {
            j += 1;
        }
        let id = terurut[i];
        vektor.push((id, ((j - i) as f64 / total) * idf[id as usize]));
        i = j;
    }
    let panjang: f64 = vektor.iter().map(|(_, nilai)| nilai * nilai).sum::<f64>().sqrt();
    if panjang == 0.0 {
        return Vec::new();
    }
    for (_, nilai) in vektor.iter_mut() {
        *nilai /= panjang;
    }
    vektor
}

// Memotong teks menjadi segmen ukuran karakter dengan overlap,
// sama seperti potong_teks() di Python: spasi berurutan diringkas
// jadi satu, segmen di-trim, berhenti saat ujung teks tercapai.
// Penghitungan memakai karakter (bukan byte) agar sama dengan Python.
#[pyfunction]
fn potong_teks(teks: &str, ukuran: usize, overlap: usize) -> PyResult<Vec<String>> {
    if ukuran <= overlap {
        return Err(pyo3::exceptions::PyValueError::new_err(
            "ukuran chunk harus lebih besar dari overlap.",
        ));
    }
    let bersih: Vec<char> = teks
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .chars()
        .collect();
    if bersih.is_empty() {
        return Ok(Vec::new());
    }
    let langkah = ukuran - overlap;
    let mut hasil: Vec<String> = Vec::new();
    let mut awal = 0usize;
    loop {
        let akhir = (awal + ukuran).min(bersih.len());
        let segmen: String = bersih[awal..akhir].iter().collect();
        let segmen = segmen.trim().to_string();
        if !segmen.is_empty() {
            hasil.push(segmen);
        }
        if awal + ukuran >= bersih.len() {
            break;
        }
        awal += langkah;
    }
    Ok(hasil)
}

/// Indeks TF-IDF: kata diubah jadi nomor (id) sekali saat indeks
/// dibangun, lalu kosakata, IDF, dan vektor tiap potongan disimpan
/// di Rust, jadi pencarian tidak bolak-balik ke Python.
#[pyclass]
struct IndeksRust {
    kata_ke_id: HashMap<String, u32>,
    idf: Vec<f64>,
    // Indeks terbalik: per kata, daftar (nomor potongan, bobot).
    // Pencarian hanya menyentuh potongan yang memuat kata pertanyaan.
    postings: Vec<Vec<(usize, f64)>>,
    jumlah_potongan: usize,
}

#[pymethods]
impl IndeksRust {
    // Membangun kosakata, nilai IDF, dan vektor tiap potongan dokumen
    // dari daftar teks potongan yang dikirim Python.
    #[new]
    fn baru(daftar_teks: Vec<String>) -> Self {
        let mut kata_ke_id: HashMap<String, u32> = HashMap::new();
        let mut frekuensi_dokumen: Vec<usize> = Vec::new();
        let mut token_per_potongan: Vec<Vec<u32>> = Vec::with_capacity(daftar_teks.len());
        for teks in &daftar_teks {
            let mut token_id: Vec<u32> = Vec::new();
            for kata in tokenisasi(teks) {
                let id = match kata_ke_id.get(&kata) {
                    Some(&id) => id,
                    None => {
                        let id = kata_ke_id.len() as u32;
                        kata_ke_id.insert(kata, id);
                        frekuensi_dokumen.push(0);
                        id
                    }
                };
                token_id.push(id);
            }
            // Frekuensi dokumen menghitung kata unik per potongan.
            let mut unik = token_id.clone();
            unik.sort_unstable();
            unik.dedup();
            for id in unik {
                frekuensi_dokumen[id as usize] += 1;
            }
            token_per_potongan.push(token_id);
        }
        let jumlah_dokumen = daftar_teks.len() as f64;
        let idf: Vec<f64> = frekuensi_dokumen
            .iter()
            .map(|&df| ((1.0 + jumlah_dokumen) / (1.0 + df as f64)).ln() + 1.0)
            .collect();
        let mut postings: Vec<Vec<(usize, f64)>> = vec![Vec::new(); idf.len()];
        for (nomor, token) in token_per_potongan.iter().enumerate() {
            for (id, bobot) in vektor_tfidf(token, &idf) {
                postings[id as usize].push((nomor, bobot));
            }
        }
        IndeksRust {
            kata_ke_id,
            idf,
            postings,
            jumlah_potongan: daftar_teks.len(),
        }
    }

    // Mencari top_k potongan paling relevan; mengembalikan pasangan
    // (nomor potongan, skor) hanya untuk skor di atas 0, terurut
    // menurun. Urutan seri sama dengan versi Python (stabil).
    fn cari(&self, pertanyaan: &str, top_k: usize) -> Vec<(usize, f64)> {
        // Kata pertanyaan yang tidak ada di kosakata dibuang, sama
        // seperti Python yang hanya memakai kata di dalam idf.
        let token_id: Vec<u32> = tokenisasi(pertanyaan)
            .iter()
            .filter_map(|kata| self.kata_ke_id.get(kata).copied())
            .collect();
        let vektor_tanya = vektor_tfidf(&token_id, &self.idf);
        if vektor_tanya.is_empty() {
            return Vec::new();
        }
        // Skor diakumulasi hanya pada potongan yang memuat kata
        // pertanyaan, lewat indeks terbalik.
        let mut akumulasi = vec![0.0f64; self.jumlah_potongan];
        let mut tersentuh: Vec<usize> = Vec::new();
        for (id, bobot_tanya) in &vektor_tanya {
            for &(nomor, bobot) in &self.postings[*id as usize] {
                if akumulasi[nomor] == 0.0 {
                    tersentuh.push(nomor);
                }
                akumulasi[nomor] += bobot_tanya * bobot;
            }
        }
        let mut skor: Vec<(usize, f64)> = tersentuh
            .into_iter()
            .map(|nomor| (nomor, akumulasi[nomor]))
            .filter(|(_, nilai)| *nilai > 0.0)
            .collect();
        // Urutkan nomor dulu agar skor seri stabil seperti Python.
        skor.sort_by_key(|(nomor, _)| *nomor);
        // sort_by bersifat stabil, jadi skor seri mempertahankan
        // urutan potongan aslinya seperti sorted() di Python.
        skor.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));
        skor.truncate(top_k);
        skor
    }
}

// Mendaftarkan fungsi dan kelas di atas sebagai modul Python
// bernama vity_rag_rust.
#[pymodule]
fn vity_rag_rust(modul: &Bound<'_, PyModule>) -> PyResult<()> {
    modul.add_function(wrap_pyfunction!(potong_teks, modul)?)?;
    modul.add_class::<IndeksRust>()?;
    Ok(())
}
