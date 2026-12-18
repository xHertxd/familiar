from functools import lru_cache
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

_API_ROOT = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(_API_ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_env: str = "development"
    app_secret_key: str = "dev-insecure-secret-change-me-at-least-32-bytes"
    cors_origins: str = "http://localhost:3000"

    database_url: str = ""
    supabase_url: str = ""
    supabase_anon_key: str = ""
    supabase_service_role_key: str = ""
    supabase_jwt_secret: str = ""
    supabase_storage_bucket: str = "familiar-media"

    storage_backend: str = "supabase"  # "supabase" | "local"
    local_storage_dir: str = "./local_storage"

    groq_api_key: str = ""
    groq_stt_model: str = "whisper-large-v3-turbo"
    groq_llm_model: str = "openai/gpt-oss-20b"

    face_model_name: str = "buffalo_sc"
    face_match_threshold: float = 0.45
    face_margin_threshold: float = 0.08
    face_warmup_on_start: bool = True

    caregiver_unlock_ttl_minutes: int = 60 * 24 * 365 * 5
    patient_session_ttl_hours: int = 24 * 365 * 10

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
