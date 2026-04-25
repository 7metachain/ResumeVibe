"""Configuration loader.

Combines:
  - .env (via pydantic-settings)
  - config.yaml (keywords, cities, intervals)

Usage:
    from scraper_service.config import settings, task_config
    print(settings.supabase_url, task_config.keywords)
"""
from __future__ import annotations

from functools import lru_cache
from pathlib import Path

import yaml
from pydantic import BaseModel
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Environment-derived runtime settings."""

    supabase_url: str
    supabase_service_role_key: str

    scraper_api_key: str = "dev-shared-secret"
    scraper_port: int = 8000
    scraper_host: str = "0.0.0.0"

    boss_request_delay_min: float = 0.3
    boss_request_delay_max: float = 1.0
    daily_quota_per_account: int = 200

    scheduler_enabled: bool = True
    scheduler_interval_seconds: int = 3600

    alert_webhook_url: str | None = None

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")


class TaskConfig(BaseModel):
    """Tasks defined in config.yaml."""

    keywords: list[str]
    cities: list[str]
    per_task_limit: int = 30
    interval_seconds: int = 3600


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]


@lru_cache
def get_task_config(path: str | Path = "config.yaml") -> TaskConfig:
    p = Path(path)
    if not p.exists():
        # Allow running without yaml in tests
        return TaskConfig(keywords=["python"], cities=["杭州"])
    data = yaml.safe_load(p.read_text(encoding="utf-8"))
    return TaskConfig.model_validate(data)


# Note: Always use `get_settings()` / `get_task_config()`, never module-level
# globals. This keeps `import scraper_service.config` cheap and lets tests
# override env vars before settings are materialized.
