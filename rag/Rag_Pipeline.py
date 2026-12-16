"""
Upgraded Modular RAG (Retrieval-Augmented Generation) Pipeline.

Fitur utama:
1. Pembacaan dokumen lokal (.txt, .md, .pdf).
2. Pemotongan teks (chunking) dengan overlap yang dapat diatur.
3. Dual Retriever:
   - Dense Vector Embeddings via Gemini API (gemini-embedding-001) jika GEMINI_API_KEY tersedia.
   - Local TF-IDF + Cosine Similarity (NumPy) sebagai fallback offline gratis.
4. Penyimpanan & pemuatan indeks persisten (.json) agar tidak perlu re-embedding berulang.
5. Mode interaktif CLI (--interactive) dan generasi jawaban via Gemini API.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import re
import urllib.error
import urllib.request
from collections import Counter
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Dict, List, Optional, Protocol, Tuple

import numpy as np

try:
    from pypdf import PdfReader
except ImportError:
    PdfReader = None


@dataclass
class DocumentChunk:
    """Representasi satu potongan teks (chunk) beserta metadata sumbernya."""

    chunk_id: int
    source: str
    text: str


class RetrieverProtocol(Protocol):
    """Antarmuka standar untuk kelas pencari (retriever) pada pipeline RAG."""

    # Mencari potongan teks paling relevan terhadap pertanyaan.
    def search(self, query: str, top_k: int = 3) -> List[Tuple[DocumentChunk, float]]:
        """Mencari top_k chunk paling relevan terhadap query."""
        ...


# Memecah teks menjadi token kata huruf kecil.
def tokenize(text: str) -> List[str]:
    """
    Memecah teks menjadi daftar kata (token) huruf kecil tanpa tanda baca.

    Parameters:
        text (str): Teks masukan yang akan ditokenisasi.

    Main Behavior:
        Mengubah teks ke huruf kecil lalu mengekstrak token alfanumerik
        menggunakan regex untuk kebutuhan indeks TF-IDF lokal.
    """
    return re.findall(r"[a-z0-9]+", text.lower())


# Membaca teks dari berkas .txt, .md, atau .pdf.
def load_text_from_file(file_path: Path) -> str:
    """
    Membaca isi teks dari file .txt, .md, atau .pdf.

    Parameters:
        file_path (Path): Lokasi file dokumen yang akan dibaca.

    Main Behavior:
        Membaca file teks UTF-8 secara langsung, atau mengekstrak teks tiap
        halaman PDF menggunakan pustaka pypdf.
    """
    suffix = file_path.suffix.lower()
    if suffix in {".txt", ".md"}:
        return file_path.read_text(encoding="utf-8", errors="ignore")

    if suffix == ".pdf":
        if PdfReader is None:
            raise ImportError(
                "Pustaka 'pypdf' belum terpasang. Jalankan: pip install pypdf"
            )
        reader = PdfReader(str(file_path))
        pages = [page.extract_text() or "" for page in reader.pages]
        return "\n".join(pages)

    raise ValueError(f"Format file tidak didukung: {file_path.suffix}")


# Memuat semua dokumen yang didukung dari satu folder.
def load_documents(docs_dir: Path) -> List[Tuple[str, str]]:
    """
    Memuat seluruh dokumen yang didukung dari suatu direktori.

    Parameters:
        docs_dir (Path): Path direktori yang berisi file dokumen.

    Main Behavior:
        Memindai direktori target secara terurut, memfilter file .txt, .md,
        dan .pdf yang tidak kosong, lalu mengembalikan pasangan (nama_file, teks).
    """
    supported = {".txt", ".md", ".pdf"}
    documents: List[Tuple[str, str]] = []

    for path in sorted(docs_dir.iterdir()):
        if path.is_file() and path.suffix.lower() in supported:
            content = load_text_from_file(path).strip()
            if content:
                documents.append((path.name, content))

    return documents


# Memotong teks panjang menjadi chunk dengan overlap.
def chunk_text(
    text: str,
    source: str,
    chunk_size: int = 600,
    overlap: int = 100,
    start_id: int = 0,
) -> List[DocumentChunk]:
    """
    Memotong teks panjang menjadi beberapa chunk dengan overlap antar bagian.

    Parameters:
        text (str): Teks lengkap dari satu dokumen.
        source (str): Nama file atau identifier sumber dokumen.
        chunk_size (int): Panjang maksimal karakter per chunk.
        overlap (int): Jumlah karakter tumpang tindih antar chunk berurutan.
        start_id (int): ID awal untuk penomoran chunk.

    Main Behavior:
        Menormalisasi spasi berlebih lalu menggeser jendela karakter sebesar
        (chunk_size - overlap) agar konteks kalimat tetap terjaga.
    """
    if chunk_size <= overlap:
        raise ValueError("chunk_size harus lebih besar dari overlap.")

    cleaned = re.sub(r"\s+", " ", text).strip()
    if not cleaned:
        return []

    chunks: List[DocumentChunk] = []
    step = chunk_size - overlap
    current_id = start_id

    for start in range(0, len(cleaned), step):
        segment = cleaned[start : start + chunk_size].strip()
        if segment:
            chunks.append(
                DocumentChunk(chunk_id=current_id, source=source, text=segment)
            )
            current_id += 1
        if start + chunk_size >= len(cleaned):
            break

    return chunks


# Menghitung hash korpus untuk memeriksa cache indeks.
def compute_corpus_hash(chunks: List[DocumentChunk]) -> str:
    """
    Menghasilkan hash SHA-256 unik untuk kumpulan chunk dokumen.

    Parameters:
        chunks (List[DocumentChunk]): Daftar chunk yang akan dihitung hash-nya.

    Main Behavior:
        Menggabungkan sumber dan teks setiap chunk menjadi digest SHA-256 untuk
        mendeteksi apakah isi dokumen berubah sebelum memuat cache indeks.
    """
    hasher = hashlib.sha256()
    for chunk in chunks:
        hasher.update(chunk.source.encode("utf-8"))
        hasher.update(chunk.text.encode("utf-8"))
    return hasher.hexdigest()


# Menormalisasi vektor agar dot product menjadi cosine similarity.
def normalize_vectors(vectors: np.ndarray) -> np.ndarray:
    """
    Melakukan normalisasi L2 pada matriks atau vektor NumPy.

    Parameters:
        vectors (np.ndarray): Array 1D atau 2D berisi vektor fitur/embedding.

    Main Behavior:
        Membagi setiap vektor dengan panjang L2-nya agar perkalian dot product
        langsung merepresentasikan nilai Cosine Similarity.
    """
    if vectors.ndim == 1:
        norm = float(np.linalg.norm(vectors))
        return vectors / norm if norm > 0 else vectors

    norms = np.linalg.norm(vectors, axis=1, keepdims=True)
    norms[norms == 0] = 1.0
    return vectors / norms


class LocalTFIDFIndex:
    """Indeks vektor offline berbasis TF-IDF dan Cosine Similarity menggunakan NumPy."""

    # Menginisialisasi objek dan menyiapkan indeksnya.
    def __init__(self, chunks: List[DocumentChunk]) -> None:
        """
        Menginisialisasi dan membangun matriks TF-IDF dari daftar chunk.

        Parameters:
            chunks (List[DocumentChunk]): Kumpulan chunk dokumen yang akan diindeks.

        Main Behavior:
            Membangun kosakata unik, menghitung nilai IDF tiap kata, dan
            mengonversi seluruh chunk menjadi matriks vektor ternormalisasi L2.
        """
        self.chunks = chunks
        self.vocab: Dict[str, int] = {}
        self.idf: np.ndarray = np.array([])
        self.matrix: np.ndarray = np.array([])
        self._build_index()

    # Membangun matriks TF-IDF dari seluruh chunk.
    def _build_index(self) -> None:
        """
        Menghitung bobot TF-IDF untuk seluruh chunk dan menormalisasi vektornya.

        Parameters:
            None

        Main Behavior:
            Menghitung document frequency (DF), inverse document frequency (IDF),
            serta menyusun matriks dokumen x kosakata dengan normalisasi L2.
        """
        if not self.chunks:
            return

        tokenized_docs = [tokenize(chunk.text) for chunk in self.chunks]
        df: Counter[str] = Counter()
        for tokens in tokenized_docs:
            df.update(set(tokens))

        self.vocab = {term: idx for idx, term in enumerate(sorted(df.keys()))}
        num_docs = len(tokenized_docs)
        vocab_size = len(self.vocab)

        self.idf = np.zeros(vocab_size, dtype=np.float32)
        for term, idx in self.vocab.items():
            self.idf[idx] = math.log((1 + num_docs) / (1 + df[term])) + 1.0

        matrix = np.zeros((num_docs, vocab_size), dtype=np.float32)
        for row_idx, tokens in enumerate(tokenized_docs):
            if not tokens:
                continue
            tf = Counter(tokens)
            total = len(tokens)
            for term, count in tf.items():
                col_idx = self.vocab[term]
                matrix[row_idx, col_idx] = (count / total) * self.idf[col_idx]

        self.matrix = normalize_vectors(matrix)

    # Mengubah pertanyaan menjadi vektor TF-IDF.
    def _vectorize_query(self, query: str) -> np.ndarray:
        """
        Mengubah teks pertanyaan (query) menjadi vektor TF-IDF ternormalisasi.

        Parameters:
            query (str): Pertanyaan dari pengguna.

        Main Behavior:
            Menghitung bobot TF-IDF untuk kata query yang ada di kosakata lalu
            melakukan normalisasi L2.
        """
        vec = np.zeros(len(self.vocab), dtype=np.float32)
        tokens = tokenize(query)
        if not tokens:
            return vec

        tf = Counter(tokens)
        total = len(tokens)
        for term, count in tf.items():
            if term in self.vocab:
                idx = self.vocab[term]
                vec[idx] = (count / total) * self.idf[idx]

        return normalize_vectors(vec)

    # Mencari potongan teks paling relevan terhadap pertanyaan.
    def search(self, query: str, top_k: int = 3) -> List[Tuple[DocumentChunk, float]]:
        """
        Mencari chunk paling relevan terhadap pertanyaan menggunakan Cosine Similarity.

        Parameters:
            query (str): Pertanyaan yang ingin dicari konteksnya.
            top_k (int): Jumlah hasil teratas yang dikembalikan.

        Main Behavior:
            Menghitung dot product matriks dokumen dengan vektor query, lalu
            mengurutkan dan mengembalikan top_k chunk dengan skor di atas 0.
        """
        if not self.chunks or self.matrix.size == 0:
            return []

        q_vec = self._vectorize_query(query)
        scores = self.matrix @ q_vec
        top_indices = np.argsort(scores)[::-1][:top_k]

        results: List[Tuple[DocumentChunk, float]] = []
        for idx in top_indices:
            score = float(scores[idx])
            if score > 0:
                results.append((self.chunks[int(idx)], score))
        return results


class GeminiEmbeddingIndex:
    """Indeks vektor semantik (dense embeddings) menggunakan Gemini Embedding API."""

    # Menginisialisasi objek dan menyiapkan indeksnya.
    def __init__(
        self,
        chunks: List[DocumentChunk],
        api_key: str,
        model: str = "gemini-embedding-001",
        dimensions: int = 768,
        index_file: Optional[Path] = None,
        min_score: float = 0.3,
    ) -> None:
        """
        Menginisialisasi indeks dense embedding dari cache lokal atau API Gemini.

        Parameters:
            chunks (List[DocumentChunk]): Daftar chunk dokumen yang akan diindeks.
            api_key (str): Kunci API Google Gemini.
            model (str): Nama model embedding Gemini (default: gemini-embedding-001).
            dimensions (int): Dimensi vektor output (default: 768 untuk efisiensi).
            index_file (Optional[Path]): Path file JSON untuk menyimpan/memuat cache vektor.
            min_score (float): Ambang skor minimum hasil pencarian dense (bawaan 0.3).

        Main Behavior:
            Memeriksa apakah file cache cocok dengan hash korpus saat ini; jika tidak,
            menghasilkan embedding baru untuk tiap chunk lalu menyimpannya ke cache.
        """
        self.chunks = chunks
        self.api_key = api_key
        self.model = model
        self.dimensions = dimensions
        self.index_file = index_file
        self.min_score = min_score
        self.matrix: np.ndarray = np.array([])
        self._load_or_build_index()

    # Memanggil Gemini untuk mengubah teks menjadi vektor embedding.
    def _embed_text(self, text: str, task_type: str) -> np.ndarray:
        """
        Memanggil endpoint embedContent Gemini API untuk satu teks.

        Parameters:
            text (str): Teks yang akan diubah menjadi vektor embedding.
            task_type (str): Tipe tugas embedding ('RETRIEVAL_DOCUMENT' atau 'RETRIEVAL_QUERY').

        Main Behavior:
            Mengirim request HTTP POST ke API Gemini dan menormalisasi L2 vektor
            hasilnya agar siap digunakan untuk perhitungan Cosine Similarity.
        """
        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{self.model}:embedContent"
        )
        payload = {
            "model": f"models/{self.model}",
            "content": {"parts": [{"text": text}]},
            "taskType": task_type,
            "outputDimensionality": self.dimensions,
        }
        data = json.dumps(payload).encode("utf-8")
        req = urllib.request.Request(
            url,
            data=data,
            headers={"Content-Type": "application/json", "x-goog-api-key": self.api_key},
            method="POST",
        )

        with urllib.request.urlopen(req, timeout=30) as resp:
            body = json.loads(resp.read().decode("utf-8"))
            values = np.array(body["embedding"]["values"], dtype=np.float32)
            return normalize_vectors(values)

    # Memuat cache embedding atau membangunnya lewat API.
    def _load_or_build_index(self) -> None:
        """
        Memuat matriks embedding dari file JSON jika valid, atau membangun ulang via API.

        Parameters:
            None

        Main Behavior:
            Membandingkan corpus_hash dan konfigurasi model pada file cache; jika
            belum ada atau korpus berubah, melakukan embedding ulang semua chunk.
        """
        if not self.chunks:
            return

        corpus_hash = compute_corpus_hash(self.chunks)
        if self.index_file and self.index_file.exists():
            try:
                cached = json.loads(self.index_file.read_text(encoding="utf-8"))
                if (
                    cached.get("corpus_hash") == corpus_hash
                    and cached.get("model") == self.model
                    and cached.get("dimensions") == self.dimensions
                ):
                    self.matrix = np.array(cached["embeddings"], dtype=np.float32)
                    return
            except (json.JSONDecodeError, KeyError):
                pass

        vectors = [
            self._embed_text(chunk.text, task_type="RETRIEVAL_DOCUMENT")
            for chunk in self.chunks
        ]
        self.matrix = np.vstack(vectors)

        if self.index_file:
            self.index_file.parent.mkdir(parents=True, exist_ok=True)
            cache_payload = {
                "corpus_hash": corpus_hash,
                "model": self.model,
                "dimensions": self.dimensions,
                "chunks": [asdict(chunk) for chunk in self.chunks],
                "embeddings": self.matrix.tolist(),
            }
            self.index_file.write_text(
                json.dumps(cache_payload, ensure_ascii=False), encoding="utf-8"
            )

    # Mencari potongan teks paling relevan terhadap pertanyaan.
    def search(self, query: str, top_k: int = 3) -> List[Tuple[DocumentChunk, float]]:
        """
        Mencari chunk paling relevan secara semantik terhadap query pengguna.

        Parameters:
            query (str): Pertanyaan dari pengguna.
            top_k (int): Jumlah hasil teratas yang dikembalikan.

        Main Behavior:
            Mengubah query menjadi vektor embedding RETRIEVAL_QUERY, menghitung
            Cosine Similarity ke seluruh chunk, lalu mengembalikan top_k terbaik.
        """
        if not self.chunks or self.matrix.size == 0:
            return []

        q_vec = self._embed_text(query, task_type="RETRIEVAL_QUERY")
        scores = self.matrix @ q_vec
        top_indices = np.argsort(scores)[::-1][:top_k]

        # Saring potongan di bawah ambang minimum agar konteks tetap relevan.
        return [
            (self.chunks[int(idx)], float(scores[idx]))
            for idx in top_indices
            if float(scores[idx]) >= self.min_score
        ]


# Menyusun prompt berisi konteks dokumen dan pertanyaan.
def build_prompt(query: str, retrieved: List[Tuple[DocumentChunk, float]]) -> str:
    """
    Menyusun prompt terstruktur berisi konteks hasil retrieval dan pertanyaan user.

    Parameters:
        query (str): Pertanyaan asli dari pengguna.
        retrieved (List[Tuple[DocumentChunk, float]]): Hasil chunk relevan beserta skornya.

    Main Behavior:
        Menggabungkan potongan teks sumber menjadi blok konteks berlabel agar
        model bahasa menjawab hanya berdasarkan fakta di dalam dokumen.
    """
    context_blocks = [
        f"[Sumber: {chunk.source} | Skor: {score:.3f}]\n{chunk.text}"
        for chunk, score in retrieved
    ]
    context_text = "\n\n---\n\n".join(context_blocks)

    return (
        "Jawab pertanyaan berikut hanya berdasarkan konteks dokumen di bawah ini. "
        "Sertakan nama sumber dokumen jika relevan. Jika jawabannya tidak tersedia "
        "di konteks, katakan dengan jujur bahwa informasi tidak ditemukan.\n\n"
        f"KONTEKS:\n{context_text}\n\n"
        f"PERTANYAAN: {query}\n"
        "JAWABAN:"
    )


# Meminta Gemini menyusun jawaban dari prompt RAG.
def generate_answer_gemini(
    prompt: str,
    api_key: str,
    model: str = "gemini-2.5-flash",
) -> str:
    """
    Mengirim prompt RAG ke Gemini REST API untuk menghasilkan jawaban alami.

    Parameters:
        prompt (str): Prompt lengkap berisi konteks dan pertanyaan.
        api_key (str): Kunci API Google Gemini.
        model (str): Nama model Gemini yang digunakan.

    Main Behavior:
        Melakukan HTTP POST request ke endpoint generateContent menggunakan
        urllib bawaan Python tanpa memerlukan SDK tambahan.
    """
    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{model}:generateContent"
    )
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"temperature": 0.2},
    }
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=data,
        headers={"Content-Type": "application/json", "x-goog-api-key": api_key},
        method="POST",
    )

    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            body = json.loads(resp.read().decode("utf-8"))
            return body["candidates"][0]["content"]["parts"][0]["text"].strip()
    except (urllib.error.URLError, KeyError, IndexError) as exc:
        return f"[Gagal memanggil Gemini API: {exc}]"


# Menyediakan dokumen contoh bawaan untuk uji coba.
def get_sample_documents() -> List[Tuple[str, str]]:
    """
    Menyediakan dokumen contoh bawaan jika pengguna belum menyiapkan folder dokumen.

    Parameters:
        None

    Main Behavior:
        Mengembalikan daftar pasangan (nama_sumber, teks) berisi contoh panduan
        administrasi lingkungan RT untuk pengujian pipeline RAG secara langsung.
    """
    return [
        (
            "panduan_layanan_rt.txt",
            "Layanan Pengantar Surat Domisili dan Keterangan Usaha di RT 04 dibuka "
            "setiap hari Senin hingga Jumat pukul 19.00 sampai 21.00 WIB di balai RT. "
            "Warga wajib membawa fotokopi KTP dan Kartu Keluarga (KK) yang masih berlaku.",
        ),
        (
            "aturan_iuran_kas.txt",
            "Iuran kas wajib bulanan warga sebesar Rp25.000 per kepala keluarga "
            "dibayarkan paling lambat tanggal 10 setiap bulan kepada bendahara RT. "
            "Dana kas digunakan untuk kebersihan lingkungan, lampu jalan, dan dana sosial.",
        ),
    ]


# Memilih retriever dense atau TF-IDF sesuai mode.
def create_retriever(
    chunks: List[DocumentChunk],
    mode: str,
    api_key: str,
    index_file: Optional[Path] = None,
) -> Tuple[RetrieverProtocol, str]:
    """
    Memilih dan menginisialisasi retriever terbaik sesuai mode dan ketersediaan API key.

    Parameters:
        chunks (List[DocumentChunk]): Kumpulan chunk dokumen yang siap diindeks.
        mode (str): Pilihan mode retriever ('auto', 'dense', atau 'tfidf').
        api_key (str): Kunci API Google Gemini dari environment variable.
        index_file (Optional[Path]): Path file cache JSON untuk mode dense embedding.

    Main Behavior:
        Menggunakan GeminiEmbeddingIndex jika mode 'dense' atau ('auto' dan api_key ada),
        dengan fallback otomatis ke LocalTFIDFIndex jika API gagal atau key kosong.
    """
    use_dense = mode == "dense" or (mode == "auto" and bool(api_key))
    if use_dense:
        if not api_key:
            raise ValueError("Mode 'dense' membutuhkan environment variable GEMINI_API_KEY.")
        try:
            return (
                GeminiEmbeddingIndex(chunks=chunks, api_key=api_key, index_file=index_file),
                "dense (gemini-embedding-001)",
            )
        except urllib.error.URLError as exc:
            if mode == "dense":
                raise
            print(f"[Peringatan] Gagal akses Gemini Embedding ({exc}), beralih ke TF-IDF.")

    return LocalTFIDFIndex(chunks), "tfidf (lokal offline)"


# Menjawab satu pertanyaan dan menampilkan konteksnya.
def answer_query(
    query: str,
    retriever: RetrieverProtocol,
    api_key: str,
    top_k: int,
) -> None:
    """
    Mencari konteks untuk satu pertanyaan dan menampilkan hasilnya ke terminal.

    Parameters:
        query (str): Pertanyaan yang diajukan pengguna.
        retriever (RetrieverProtocol): Objek retriever aktif (Dense atau TF-IDF).
        api_key (str): Kunci API Google Gemini untuk generasi jawaban opsional.
        top_k (int): Jumlah potongan konteks terbaik yang diambil.

    Main Behavior:
        Menjalankan pencarian top_k chunk, mencetak ringkasan skor relevansi,
        dan memanggil Gemini LLM untuk menyusun jawaban akhir jika api_key tersedia.
    """
    retrieved = retriever.search(query, top_k=top_k)
    print(f"\nPertanyaan: {query}")

    if not retrieved:
        print("Tidak ada konteks relevan yang ditemukan di dokumen.")
        return

    print("=== Konteks Relevan (Top Retrieval) ===")
    for rank, (chunk, score) in enumerate(retrieved, start=1):
        print(f"{rank}. [{chunk.source}] (skor={score:.3f})")
        print(f"   {chunk.text}")

    if api_key:
        prompt = build_prompt(query, retrieved)
        answer = generate_answer_gemini(prompt, api_key)
        print("\n=== Jawaban Gemini ===")
        print(answer)
    else:
        print(
            "\nInfo: Set GEMINI_API_KEY jika ingin mengaktifkan semantic embedding "
            "dan generasi jawaban otomatis oleh LLM."
        )


# Menjalankan alur RAG lengkap dari dokumen sampai jawaban.
def run_rag(
    query: str,
    docs_dir: Optional[Path] = None,
    top_k: int = 2,
    chunk_size: int = 600,
    overlap: int = 100,
    mode: str = "auto",
    index_file: Optional[Path] = None,
    interactive: bool = False,
) -> None:
    """
    Menjalankan alur lengkap RAG dari pemuatan dokumen hingga mode tanya-jawab.

    Parameters:
        query (str): Pertanyaan awal jika tidak menggunakan mode interaktif.
        docs_dir (Optional[Path]): Direktori dokumen lokal (.txt, .md, .pdf).
        top_k (int): Jumlah potongan konteks terbaik yang diambil.
        chunk_size (int): Ukuran karakter per chunk.
        overlap (int): Jumlah karakter overlap antar chunk.
        mode (str): Mode retriever ('auto', 'dense', atau 'tfidf').
        index_file (Optional[Path]): Path file JSON untuk cache vektor embedding.
        interactive (bool): Mengaktifkan loop tanya-jawab interaktif di terminal.

    Main Behavior:
        Memuat dan memotong dokumen menjadi chunk, membangun retriever sesuai mode,
        lalu memproses satu pertanyaan atau masuk ke sesi interaktif hingga user keluar.
    """
    if docs_dir and docs_dir.exists():
        raw_docs = load_documents(docs_dir)
    else:
        raw_docs = get_sample_documents()

    all_chunks: List[DocumentChunk] = []
    for source, text in raw_docs:
        new_chunks = chunk_text(
            text=text,
            source=source,
            chunk_size=chunk_size,
            overlap=overlap,
            start_id=len(all_chunks),
        )
        all_chunks.extend(new_chunks)

    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    retriever, active_mode = create_retriever(
        chunks=all_chunks,
        mode=mode,
        api_key=api_key,
        index_file=index_file,
    )

    print(
        f"Dokumen: {len(raw_docs)} | Chunk: {len(all_chunks)} | Retriever: {active_mode}"
    )

    if not interactive:
        answer_query(query=query, retriever=retriever, api_key=api_key, top_k=top_k)
        return

    print("Mode interaktif aktif. Ketik 'exit' atau 'quit' untuk keluar.")
    while True:
        try:
            user_input = input("\nTanya > ").strip()
        except (EOFError, KeyboardInterrupt):
            print("\nKeluar dari sesi RAG.")
            break

        if user_input.lower() in {"exit", "quit", "q"}:
            print("Keluar dari sesi RAG.")
            break
        if not user_input:
            continue

        answer_query(query=user_input, retriever=retriever, api_key=api_key, top_k=top_k)


# Titik masuk CLI untuk menjalankan pipeline RAG.
def main() -> None:
    """
    Titik masuk utama CLI untuk menjalankan pipeline RAG versi upgrade.

    Parameters:
        None

    Main Behavior:
        Mem-parsing argumen CLI (--query, --docs, --top-k, --mode, --index-file,
        --interactive) lalu memanggil run_rag.
    """
    parser = argparse.ArgumentParser(description="Upgraded RAG Pipeline (Python)")
    parser.add_argument(
        "--query",
        type=str,
        default="Berapa iuran kas bulanan warga dan kapan batas bayarnya?",
        help="Pertanyaan yang ingin ditanyakan ke sistem RAG.",
    )
    parser.add_argument(
        "--docs",
        type=str,
        default=None,
        help="Path folder berisi file .txt, .md, atau .pdf.",
    )
    parser.add_argument(
        "--top-k",
        type=int,
        default=2,
        help="Jumlah chunk paling relevan yang diambil.",
    )
    parser.add_argument(
        "--chunk-size",
        type=int,
        default=600,
        help="Ukuran karakter per chunk (bawaan 600).",
    )
    parser.add_argument(
        "--overlap",
        type=int,
        default=100,
        help="Jumlah karakter overlap antar chunk (bawaan 100).",
    )
    parser.add_argument(
        "--mode",
        type=str,
        choices=["auto", "dense", "tfidf"],
        default="auto",
        help="Metode retrieval: auto (dense jika ada API key), dense, atau tfidf.",
    )
    parser.add_argument(
        "--index-file",
        type=str,
        default=".rag_index_cache.json",
        help="Path file cache JSON untuk menyimpan vektor dense embedding.",
    )
    parser.add_argument(
        "--interactive",
        action="store_true",
        help="Jalankan sesi tanya-jawab interaktif di terminal.",
    )
    args = parser.parse_args()

    docs_path = Path(args.docs) if args.docs else None
    index_path = Path(args.index_file) if args.index_file else None
    run_rag(
        query=args.query,
        docs_dir=docs_path,
        top_k=args.top_k,
        chunk_size=args.chunk_size,
        overlap=args.overlap,
        mode=args.mode,
        index_file=index_path,
        interactive=args.interactive,
    )


if __name__ == "__main__":
    main()
