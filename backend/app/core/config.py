from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str = "postgresql+psycopg://sva:sva_password@db:5432/sva_db"
    secret_key: str = "ganti-di-env"
    llm_api_key: str = ""
    llm_base_url: str = ""
    llm_model: str = ""
    api_key: str = ""  # kosong = auth mati (mode dev)
    # RAG (#25): kunci embedding Gemini opsional (kosong = TF-IDF lokal)
    # dan folder dokumen (kosong = rag/dokumen di akar repo).
    gemini_api_key: str = ""
    rag_docs_dir: str = ""
    # Pencarian web (#38): kunci API Tavily (kosong = pencarian web
    # belum aktif, endpoint menjawab mode "search-not-active").
    search_api_key: str = ""
    # Google Calendar / OAuth 2.0 (kosong = integrasi kalender belum aktif)
    google_client_id: str = ""
    google_client_secret: str = ""
    google_redirect_uri: str = "http://localhost:8000/api/calendar/callback"

    class Config:
        env_file = ".env"


settings = Settings()
