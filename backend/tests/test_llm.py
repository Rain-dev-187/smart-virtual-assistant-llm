"""Tes lapisan LLM: jawaban terpotong batas token diulang lebih longgar.

Temuan uji 17 Des 2026: jawaban pencarian web "bandingkan mesin rb26
vs 20b" hanya tampil sampai kata pembuka karena max_tokens lama (512)
terlalu kecil. Klien OpenAI di-mock, tanpa panggilan API sungguhan.
"""

import os

# Pakai SQLite lokal untuk test (sebelum app diimpor & engine dibuat)
os.environ.setdefault("DATABASE_URL", "sqlite:///./test-vity.db")

from types import SimpleNamespace

from app.core.config import settings
from app.services import llm


# Membuat klien OpenAI palsu yang menjawab berurutan dari daftar
# (isi, finish_reason), sambil mencatat max_tokens tiap panggilan.
def _klien_palsu(jawaban: list[tuple[str, str]], catatan: list[int]):
    # Meniru client.chat.completions.create milik SDK OpenAI.
    def create(model, messages, max_tokens):
        catatan.append(max_tokens)
        isi, alasan = jawaban[len(catatan) - 1]
        return SimpleNamespace(
            choices=[
                SimpleNamespace(
                    message=SimpleNamespace(content=isi),
                    finish_reason=alasan,
                )
            ]
        )

    return SimpleNamespace(
        chat=SimpleNamespace(completions=SimpleNamespace(create=create))
    )


# Persiapan: LLM dianggap terkonfigurasi dan OpenAI diganti klien palsu.
def _siapkan(monkeypatch, jawaban, catatan):
    monkeypatch.setattr(settings, "llm_api_key", "kunci-uji")
    monkeypatch.setattr(settings, "llm_model", "model-uji")
    monkeypatch.setattr(
        llm, "OpenAI", lambda **kwargs: _klien_palsu(jawaban, catatan)
    )


# Tes: jawaban terpotong (finish_reason length) diulang dengan batas
# token dua kali lipat dan hasil utuhnya yang dikembalikan.
def test_jawaban_terpotong_diulang_lebih_longgar(monkeypatch):
    catatan: list[int] = []
    _siapkan(
        monkeypatch,
        [
            ("Berdasarkan hasil pencarian yang diberikan, **", "length"),
            ("RB26 enam silinder segaris, 20B rotary dua rotor.", "stop"),
        ],
        catatan,
    )
    isi, mode = llm.generate_reply("bandingkan mesin rb26 vs 20b")
    assert mode == "llm"
    assert isi == "RB26 enam silinder segaris, 20B rotary dua rotor."
    assert catatan == [llm.MAKS_TOKEN_BALASAN, llm.MAKS_TOKEN_BALASAN * 2]


# Tes: jawaban yang tetap terpotong setelah pengulangan diberi catatan
# jujur di akhir, bukan ditampilkan seolah sudah utuh.
def test_jawaban_tetap_terpotong_diberi_catatan(monkeypatch):
    catatan: list[int] = []
    _siapkan(
        monkeypatch,
        [("Sebagian jawaban", "length"), ("Sebagian jawaban lebih panjang", "length")],
        catatan,
    )
    isi, mode = llm.generate_reply("pertanyaan panjang")
    assert mode == "llm"
    assert isi.startswith("Sebagian jawaban lebih panjang")
    assert "terpotong" in isi


# Tes: prompt sistem mengenalkan kemampuan VITY yang sebenarnya
# (chip Cari web, Tanya dokumen, konektor Google), supaya chat biasa
# tidak lagi mengaku tidak bisa internet. Temuan uji 17 Des 2026.
def test_prompt_sistem_mengenal_kemampuan_vity(monkeypatch):
    pesan_terkirim: list[dict] = []

    # Klien palsu yang mencatat messages lalu menjawab normal.
    def create(model, messages, max_tokens):
        pesan_terkirim.extend(messages)
        return SimpleNamespace(
            choices=[
                SimpleNamespace(
                    message=SimpleNamespace(content="Bisa, nyalakan chip Cari web."),
                    finish_reason="stop",
                )
            ]
        )

    monkeypatch.setattr(settings, "llm_api_key", "kunci-uji")
    monkeypatch.setattr(settings, "llm_model", "model-uji")
    monkeypatch.setattr(
        llm,
        "OpenAI",
        lambda **kwargs: SimpleNamespace(
            chat=SimpleNamespace(completions=SimpleNamespace(create=create))
        ),
    )
    isi, mode = llm.generate_reply("bisa berselancar di internet?")
    assert mode == "llm"
    sistem = pesan_terkirim[0]
    assert sistem["role"] == "system"
    assert sistem["content"] == llm.PROMPT_SISTEM
    for frasa in ("VITY", "Cari web", "Tanya dokumen", "Google Kalender",
                  "Google Drive", "Gmail", "Pengaturan"):
        assert frasa in sistem["content"]
    # Batas jujur ikut disebut: tidak membuka situs langsung dan
    # tidak bisa mengirim email.
    assert "tidak bisa mengirim email" in sistem["content"]


# Tes: jawaban normal cukup satu panggilan dengan batas token baru.
def test_jawaban_normal_satu_panggilan(monkeypatch):
    catatan: list[int] = []
    _siapkan(monkeypatch, [("Jawaban ringkas.", "stop")], catatan)
    isi, mode = llm.generate_reply("halo")
    assert (isi, mode) == ("Jawaban ringkas.", "llm")
    assert catatan == [llm.MAKS_TOKEN_BALASAN]
    assert llm.MAKS_TOKEN_BALASAN >= 2048
