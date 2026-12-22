"""Tes lapisan LLM: jawaban terpotong batas token diulang lebih longgar.

Temuan uji 17 Des 2026: jawaban pencarian web "bandingkan mesin rb26
vs 20b" hanya tampil sampai kata pembuka karena max_tokens lama (512)
terlalu kecil. Klien OpenAI di-mock, tanpa panggilan API sungguhan.
"""

import os

# Pakai SQLite lokal untuk test (sebelum app diimpor & engine dibuat)
os.environ.setdefault("DATABASE_URL", "sqlite:///./test-vity.db")

import logging
from types import SimpleNamespace

from openai import APIError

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
    monkeypatch.setattr(settings, "llm_base_url", "")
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


# Tes: prompt sistem menegaskan identitas VITY sebagai asisten
# buatan tim pengembangnya, bukan model buatan perusahaan di
# belakangnya. Temuan uji 22 Des 2026: model Nemotron lewat
# OpenRouter membuat VITY mengaku dilatih peneliti NVIDIA.
def test_prompt_sistem_tidak_mengaku_buatan_perusahaan_model():
    prompt = llm.PROMPT_SISTEM
    assert "dibuat oleh tim pengembang VITY" in prompt
    assert "bukan identitasmu" in prompt
    for perusahaan in ("NVIDIA", "Google", "Z.ai", "OpenAI"):
        assert f"buatan {perusahaan}" in prompt or perusahaan in prompt
    assert "jangan mengaku dilatih" in prompt
    # Bila ditanya modelnya, jawab jujur memakai model yang
    # dikonfigurasi pengembang tanpa mengklaim pembuatnya.
    assert "model bahasa yang dikonfigurasi pengembang" in prompt


# Tes: jawaban normal cukup satu panggilan dengan batas token baru.
def test_jawaban_normal_satu_panggilan(monkeypatch):
    catatan: list[int] = []
    _siapkan(monkeypatch, [("Jawaban ringkas.", "stop")], catatan)
    isi, mode = llm.generate_reply("halo")
    assert (isi, mode) == ("Jawaban ringkas.", "llm")
    assert catatan == [llm.MAKS_TOKEN_BALASAN]
    assert llm.MAKS_TOKEN_BALASAN >= 2048


# Membuat klien palsu yang mencatat seluruh parameter panggilan
# (termasuk extra_body) lalu menjawab normal, untuk tes model
# cadangan OpenRouter.
def _klien_pencatat_parameter(catatan: list[dict]):
    # Meniru client.chat.completions.create milik SDK OpenAI.
    def create(**parameter):
        catatan.append(parameter)
        return SimpleNamespace(
            choices=[
                SimpleNamespace(
                    message=SimpleNamespace(content="Jawaban uji."),
                    finish_reason="stop",
                )
            ]
        )

    return SimpleNamespace(
        chat=SimpleNamespace(completions=SimpleNamespace(create=create))
    )


# Persiapan tes model cadangan: atur base URL dan LLM_MODEL, lalu
# ganti OpenAI dengan klien pencatat parameter.
def _siapkan_model_cadangan(monkeypatch, base_url, llm_model, catatan):
    monkeypatch.setattr(settings, "llm_api_key", "kunci-uji")
    monkeypatch.setattr(settings, "llm_base_url", base_url)
    monkeypatch.setattr(settings, "llm_model", llm_model)
    monkeypatch.setattr(
        llm, "OpenAI", lambda **kwargs: _klien_pencatat_parameter(catatan)
    )


# Tes: beberapa model di LLM_MODEL dikirim ke OpenRouter sebagai
# daftar "models" berurutan (utama dulu), dengan "model" berisi
# model pertama. Spasi di sekitar koma dibersihkan.
def test_model_cadangan_dikirim_ke_openrouter(monkeypatch):
    catatan: list[dict] = []
    _siapkan_model_cadangan(
        monkeypatch,
        "https://openrouter.ai/api/v1",
        "nvidia/nemotron-3.5-lightning:free, google/gemma-4-31b-it:free,"
        " z-ai/glm-5.3:free",
        catatan,
    )
    isi, mode = llm.generate_reply("halo")
    assert (isi, mode) == ("Jawaban uji.", "llm")
    assert len(catatan) == 1
    assert catatan[0]["model"] == "nvidia/nemotron-3.5-lightning:free"
    assert catatan[0]["extra_body"] == {
        "models": [
            "nvidia/nemotron-3.5-lightning:free",
            "google/gemma-4-31b-it:free",
            "z-ai/glm-5.3:free",
        ]
    }


# Tes: OpenRouter menolak daftar "models" berisi lebih dari 3 model
# (galat 400 pada 22 Des 2026), jadi LLM_MODEL berisi 5 model hanya
# mengirim 3 model pertama dan mengabaikan dua sisanya.
def test_model_cadangan_openrouter_dibatasi_tiga(monkeypatch):
    catatan: list[dict] = []
    _siapkan_model_cadangan(
        monkeypatch,
        "https://openrouter.ai/api/v1",
        "nvidia/nemotron-3.5-lightning:free,google/gemma-4-31b-it:free,"
        "z-ai/glm-5.3:free,"
        "nvidia/nemotron-3.5-super-vl:free,"
        "nvidia/nemotron-3-ultra-550b-a55b:free",
        catatan,
    )
    isi, mode = llm.generate_reply("halo")
    assert (isi, mode) == ("Jawaban uji.", "llm")
    assert len(catatan) == 1
    assert catatan[0]["model"] == "nvidia/nemotron-3.5-lightning:free"
    assert catatan[0]["extra_body"] == {
        "models": [
            "nvidia/nemotron-3.5-lightning:free",
            "google/gemma-4-31b-it:free",
            "z-ai/glm-5.3:free",
        ]
    }


# Tes: penyedia selain OpenRouter tidak menerima "models" (parameter
# itu khusus OpenRouter); yang dikirim hanya model pertama, supaya
# LM Studio dan penyedia OpenAI-compatible lain tetap aman.
def test_model_cadangan_tidak_dikirim_ke_penyedia_lain(monkeypatch):
    catatan: list[dict] = []
    _siapkan_model_cadangan(
        monkeypatch,
        "http://localhost:1234/v1",
        "model-lokal,model-cadangan",
        catatan,
    )
    isi, mode = llm.generate_reply("halo")
    assert (isi, mode) == ("Jawaban uji.", "llm")
    assert catatan[0]["model"] == "model-lokal"
    assert "extra_body" not in catatan[0]


# Tes: satu model saja di OpenRouter tidak perlu daftar "models",
# panggilan tetap seperti biasa.
def test_satu_model_openrouter_tanpa_daftar_cadangan(monkeypatch):
    catatan: list[dict] = []
    _siapkan_model_cadangan(
        monkeypatch,
        "https://openrouter.ai/api/v1",
        "z-ai/glm-5.3:free",
        catatan,
    )
    isi, mode = llm.generate_reply("halo")
    assert (isi, mode) == ("Jawaban uji.", "llm")
    assert catatan[0]["model"] == "z-ai/glm-5.3:free"
    assert "extra_body" not in catatan[0]


# Tes: pemecahan LLM_MODEL membuang entri kosong dan nama berulang,
# dan LLM_MODEL yang isinya hanya koma/spasi dianggap belum
# terkonfigurasi sehingga backend menjawab mode stub.
def test_daftar_model_bersih_dan_kosong_jadi_stub(monkeypatch):
    monkeypatch.setattr(settings, "llm_model", " model-a,, model-b ,model-a, ")
    assert llm._daftar_model() == ["model-a", "model-b"]
    monkeypatch.setattr(settings, "llm_api_key", "kunci-uji")
    monkeypatch.setattr(settings, "llm_model", " , ,")
    isi, mode = llm.generate_reply("halo")
    assert mode == "stub"


# Membuat klien palsu yang selalu gagal dengan galat API tertentu,
# untuk tes pencatatan galat ke log server.
def _klien_gagal(galat):
    # Meniru client.chat.completions.create yang melempar galat API.
    def create(**parameter):
        raise galat

    return SimpleNamespace(
        chat=SimpleNamespace(completions=SimpleNamespace(create=create))
    )


# Membuat galat API palsu dengan pesan dan status HTTP tertentu
# (status None meniru galat koneksi yang tidak punya status HTTP),
# tanpa bergantung pada pustaka HTTP di balik SDK OpenAI.
def _galat_palsu(pesan, status):
    galat = APIError(pesan, request=SimpleNamespace(headers={}), body=None)
    if status is not None:
        galat.status_code = status
    return galat


# Tes: galat API (mis. 404 kebijakan data model gratis OpenRouter)
# menghasilkan mode error dengan pesan jujur yang sama, dan penyebabnya
# tercatat di log server berisi status HTTP serta pesan penyedia —
# tanpa kunci API, walau pesan galatnya kebetulan memuat kunci itu.
def test_galat_api_tercatat_di_log_tanpa_kunci(monkeypatch, caplog):
    kunci = "kunci-rahasia-uji"
    galat = _galat_palsu(f"No endpoints found for model (kunci {kunci})", 404)
    monkeypatch.setattr(settings, "llm_api_key", kunci)
    monkeypatch.setattr(settings, "llm_base_url", "https://openrouter.ai/api/v1")
    monkeypatch.setattr(settings, "llm_model", "model-uji:free")
    monkeypatch.setattr(llm, "OpenAI", lambda **kwargs: _klien_gagal(galat))
    with caplog.at_level(logging.ERROR, logger=llm.__name__):
        isi, mode = llm.generate_reply("halo")
    assert (isi, mode) == (llm.PESAN_API_GAGAL, "error")
    assert "404" in caplog.text
    assert "No endpoints found" in caplog.text
    assert kunci not in caplog.text


# Tes: galat koneksi yang tidak punya status HTTP tetap tercatat di
# log server dan menghasilkan mode error yang sama.
def test_galat_koneksi_tercatat_di_log(monkeypatch, caplog):
    galat = _galat_palsu("Connection error.", None)
    monkeypatch.setattr(settings, "llm_api_key", "kunci-uji")
    monkeypatch.setattr(settings, "llm_base_url", "https://openrouter.ai/api/v1")
    monkeypatch.setattr(settings, "llm_model", "model-uji:free")
    monkeypatch.setattr(llm, "OpenAI", lambda **kwargs: _klien_gagal(galat))
    with caplog.at_level(logging.ERROR, logger=llm.__name__):
        isi, mode = llm.generate_reply("halo")
    assert (isi, mode) == (llm.PESAN_API_GAGAL, "error")
    assert "tanpa status HTTP" in caplog.text
    assert "kunci-uji" not in caplog.text
