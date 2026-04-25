"""Supabase storage layer.

All DB writes from the scraper go through this module so we can:
  - Centralize upsert logic for the `jobs` table
  - Track account usage / quota updates atomically
  - Mock easily in tests
"""
from __future__ import annotations

from datetime import UTC, datetime
from functools import lru_cache
from typing import Any

from supabase import Client, create_client

from scraper_service.config import get_settings


class SupabaseStorage:
    def __init__(self, client: Client | None = None) -> None:
        if client is None:
            settings = get_settings()
            client = create_client(settings.supabase_url, settings.supabase_service_role_key)
        self._client: Client = client

    # ─── jobs ──────────────────────────────────────────────────

    def upsert_job(self, row: dict[str, Any]) -> str:
        """Insert or update a job by (source, source_id). Returns the row id."""
        row.setdefault("status", "active")
        row["last_seen_at"] = datetime.now(UTC).isoformat()
        result = (
            self._client.table("jobs")
            .upsert(row, on_conflict="source,source_id")
            .execute()
        )
        if not result.data:
            raise RuntimeError(f"Upsert returned no data for {row.get('source_id')}")
        return result.data[0]["id"]

    def mark_job_expired(self, job_id: str) -> None:
        self._client.table("jobs").update({"status": "expired"}).eq("id", job_id).execute()

    # ─── accounts ──────────────────────────────────────────────

    def list_active_accounts(self) -> list[dict[str, Any]]:
        result = (
            self._client.table("scraper_accounts")
            .select("*")
            .eq("status", "active")
            .order("last_used_at", desc=False, nullsfirst=True)
            .execute()
        )
        return result.data or []

    def update_account_usage(self, account_id: str, quota_delta: int = 1) -> None:
        # Read-modify-write — for higher concurrency switch to a stored procedure
        result = (
            self._client.table("scraper_accounts")
            .select("used_today")
            .eq("id", account_id)
            .single()
            .execute()
        )
        used = result.data["used_today"] + quota_delta
        self._client.table("scraper_accounts").update(
            {"used_today": used, "last_used_at": datetime.now(UTC).isoformat()}
        ).eq("id", account_id).execute()

    def cooldown_account(self, account_id: str, reason: str) -> None:
        self._client.table("scraper_accounts").update(
            {"status": "cooldown", "notes": reason}
        ).eq("id", account_id).execute()

    # ─── scraper_jobs (task scheduling) ────────────────────────

    def upsert_scheduled_task(self, keyword: str, city: str) -> None:
        self._client.table("scraper_jobs").upsert(
            {"keyword": keyword, "city": city, "enabled": True},
            on_conflict="keyword,city",
        ).execute()

    def list_due_tasks(self) -> list[dict[str, Any]]:
        now_iso = datetime.now(UTC).isoformat()
        result = (
            self._client.table("scraper_jobs")
            .select("*")
            .eq("enabled", True)
            .lte("next_run_at", now_iso)
            .execute()
        )
        return result.data or []

    def mark_task_run(self, task_id: str, scraped_count: int, next_run_iso: str) -> None:
        self._client.table("scraper_jobs").update(
            {
                "last_run_at": datetime.now(UTC).isoformat(),
                "next_run_at": next_run_iso,
                "total_scraped": scraped_count,
            }
        ).eq("id", task_id).execute()


@lru_cache
def get_storage() -> SupabaseStorage:
    """Return the process-wide storage singleton (lazy init)."""
    return SupabaseStorage()
