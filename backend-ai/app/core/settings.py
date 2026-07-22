"""Application settings for MedAtlas AI."""

from functools import lru_cache
from typing import Any

from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Environment-driven application settings."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    service_name: str = "MedAtlas AI"
    version: str = "0.1.0"
    environment: str = Field(
        default="development",
        validation_alias=AliasChoices("NODE_ENV", "ENV"),
    )
    debug: bool = False

    host: str = "0.0.0.0"
    port: int = 8000
    workers: int = 1

    api_v1_prefix: str = "/api/v1"
    docs_url: str = "/docs"
    redoc_url: str = "/redoc"
    openapi_url: str = "/openapi.json"

    log_level: str = "INFO"
    log_format: str = "json"

    allowed_origins: str = "http://localhost:3000,http://localhost:5173"

    database_url: str = "postgresql+asyncpg://app_user:password@localhost:5432/medatlas_ai"
    redis_url: str = "redis://localhost:6379/0"
    backend_api_url: str = "http://localhost:3000"

    openai_api_key: str | None = None
    anthropic_api_key: str | None = None
    gemini_api_key: str | None = None

    jwt_secret: str = "dev-secret-change-in-production"
    jwt_algorithm: str = "HS256"

    @property
    def allowed_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.allowed_origins.split(",") if origin.strip()]

    @property
    def log_level_value(self) -> int:
        import logging

        return getattr(logging, self.log_level.upper(), logging.INFO)

    def model_dump_safe(self) -> dict[str, Any]:
        """Return a redacted configuration snapshot for logs."""
        data = self.model_dump()
        for key in ("jwt_secret", "openai_api_key", "anthropic_api_key", "gemini_api_key"):
            if data.get(key):
                data[key] = "***redacted***"
        return data


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
