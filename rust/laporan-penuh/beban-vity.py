# Beban kerja lokal VITY tanpa jaringan/LLM: rute chat, avatar, RAG, batas login.
import sys
sys.path.insert(0, ".")  # dijalankan dari folder backend
from app.services.chat_otomatis import tentukan_rute
from app.services.avatar_svg import render_avatar_svg
from app.services.rag import tokenisasi, potong_teks, IndeksTFIDF, Potongan
from app.services.batas_login import sisa_kunci_otp, catat_otp_salah, reset_semua

# Menjalankan beban berulang agar profiler melihat fungsi panas VITY sendiri.
def main():
    pertanyaan = [
        "cuaca hari ini di Bandung?", "jelaskan apa itu RAG",
        "menurut dokumen yang kuunggah kesimpulannya apa?",
        "berapa harga emas sekarang?", "halo Mia apa kabar",
        "ringkasan bab 2 halaman 5", "cari di internet berita terbaru",
    ]
    dokumen = ["Laporan-Perencanaan-SDM-Kopi-Keranjang-Kelompok-10.pdf", "materi-bi.pdf"]
    teks = ("Sistem informasi membantu keputusan. " * 200)
    potongan = [Potongan(sumber=f"dok{i}.txt", teks=teks + f" topik{i}") for i in range(50)]
    indeks = IndeksTFIDF(potongan)
    hasil = 0
    for i in range(3000):
        hasil += len(tentukan_rute(pertanyaan[i % len(pertanyaan)], dokumen, dokumen[0]))
        hasil += len(render_avatar_svg("Mio", "planet"))
        hasil += len(tokenisasi(teks))
    for i in range(200):
        hasil += len(potong_teks(teks, "uji.txt"))
        hasil += len(indeks.cari("sistem informasi keputusan", top_k=5))
    reset_semua()
    for i in range(1000):
        catat_otp_salah("uji@contoh.id")
        hasil += sisa_kunci_otp("uji@contoh.id")
    print("hasil", hasil)

main()
