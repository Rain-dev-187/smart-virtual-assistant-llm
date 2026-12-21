from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str = "postgresql+psycopg://sva:sva_password@db:5432/sva_db"
    secret_key: str = "ganti-di-env"
    llm_api_key: str = ""
    llm_base_url: str = ""
    # Boleh beberapa model dipisah koma: pertama utama, sisanya
    # cadangan berurutan (dikirim sebagai "models" hanya ke
    # OpenRouter; penyedia lain memakai model pertama saja).
    llm_model: str = ""
    api_key: str = ""  # kosong = auth mati (mode dev)
    # RAG (#25): kunci embedding Gemini opsional (kosong = TF-IDF lokal)
    # dan folder dokumen (kosong = rag/dokumen di akar repo).
    gemini_api_key: str = ""
    rag_docs_dir: str = ""
    # Pencarian web (#38): kunci API Tavily (kosong = pencarian web
    # belum aktif, endpoint menjawab mode "search-not-active").
    search_api_key: str = ""
    # Google Calendar, Drive, Gmail / OAuth 2.0, satu client bersama
    # (kosong = integrasi Google belum aktif; callback bersama di
    # google_redirect_uri, layanan dibedakan lewat state)
    google_client_id: str = ""
    google_client_secret: str = ""
    google_redirect_uri: str = "http://localhost:8000/api/calendar/callback"
    # Alamat frontend; callback OAuth mengarahkan browser kembali ke sini
    # setelah layanan Google terhubung (atau gagal), bukan berhenti di JSON backend.
    frontend_url: str = "http://localhost:5173"
    # SMTP pengirim OTP email. Kosong = mode demo dev_otp.
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from: str = ""

    class Config:
        env_file = ".env"


settings = Settings()
