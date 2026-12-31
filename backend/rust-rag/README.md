# vity_rag_rust — pencarian RAG VITY dalam Rust

Chunking dan pencarian TF-IDF RAG VITY, ditulis ulang dalam Rust
dan dipanggil dari Python lewat PyO3. Rumus dan hasilnya sama persis
dengan versi Python di `../app/services/rag.py`; backend tetap
Python. Modul ini **opsional**: bila tidak terpasang, backend
otomatis memakai versi Python (fallback), hanya lebih lambat.
Mode aktif terlihat di `GET /api/rag/status` pada `mode_pencarian`
(`tfidf (lokal offline, rust)` atau `..., python)`).

## Pasang (Windows, di venv backend yang aktif)

Butuh Rust terpasang (rustup) dan maturin:

```bat
cd backend
venv\Scripts\activate
pip install maturin
cd rust-rag
maturin develop --release
```

Sesudah itu restart backend. Ulangi `maturin develop --release`
setiap kode Rust-nya berubah atau Python di-upgrade.

## Pasang (Linux/macOS)

```bash
cd backend
source venv/bin/activate
pip install maturin
cd rust-rag
maturin develop --release
```
