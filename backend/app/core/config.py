"""Application configuration for AEGIS AI FastAPI backend."""

from __future__ import annotations

from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parents[2]
PROJECT_ROOT = BASE_DIR.parent


class Settings(BaseSettings):
    APP_NAME: str = "AEGIS AI Backend"
    API_V1_PREFIX: str = "/api/v1"
    # Default targets PostgreSQL as required; override via DATABASE_URL in .env if needed.
    DATABASE_URL: str = "postgresql+psycopg://postgres:postgres@localhost:5432/aegis_ai"
    ALLOW_SQLITE_FALLBACK: bool = True
    SQLITE_FALLBACK_URL: str = f"sqlite:///{(BASE_DIR / 'aegis_dev.db').as_posix()}"
    JWT_SECRET_KEY: str = "change-this-dev-secret-key-before-production-32bytes"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 720
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"
    UPLOAD_DIR: str = str(BASE_DIR / "uploads" / "civic_reports")

    # Notification delivery integration (none | webhook | gsm_queue | phpmailer)
    NOTIFICATION_PROVIDER: str = "phpmailer"
    NOTIFICATION_WEBHOOK_URL: str = ""
    SMTP_FROM_EMAIL: str = "anish20061010@gmail.com"
    SMTP_APP_PASSWORD: str = ""
    SOS_DEFAULT_EMAIL: str = "anishsofficial10@gmail.com"
    PHP_BINARY: str = "php"
    PHPMAILER_SCRIPT: str = str(PROJECT_ROOT / "mailer" / "send_sos_mail.php")
    ALLOW_DEMO_ADMIN_SEED: bool = True

    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]


settings = Settings()
