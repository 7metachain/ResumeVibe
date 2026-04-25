"""Account selection and quota tracking for boss-cli authentication.

The pool maintains 2-3 BOSS accounts (cookies stored in `scraper_accounts` table)
and rotates them per request to spread load and minimize per-account risk.

For MVP simplicity, account state lives in DB and we acquire/release via simple
ordering (oldest `last_used_at` wins). For higher concurrency, switch to a
PG advisory lock or Redis token bucket.
"""
from __future__ import annotations

from collections.abc import Iterator
from contextlib import contextmanager

from scraper_service.storage import get_storage


class NoAvailableAccountError(RuntimeError):
    """Raised when all accounts are exhausted or in cooldown."""


class Account:
    def __init__(self, row: dict) -> None:
        self.id: str = row["id"]
        self.label: str = row["label"]
        self.cookie: dict = row["cookie_jsonb"]
        self.used_today: int = row["used_today"]
        self.daily_quota: int = row["daily_quota"]


def pick_account() -> Account:
    """Pick the least-recently-used active account that hasn't hit its quota."""
    candidates = get_storage().list_active_accounts()
    if not candidates:
        raise NoAvailableAccountError("No active scraper accounts in DB")
    for row in candidates:
        if row["used_today"] < row["daily_quota"]:
            return Account(row)
    raise NoAvailableAccountError("All accounts have hit daily quota")


@contextmanager
def acquire_account() -> Iterator[Account]:
    """Acquire an account for one operation; counts usage on success.

    Usage:
        with acquire_account() as acc:
            do_boss_call(acc.cookie)
    """
    acc = pick_account()
    try:
        yield acc
    finally:
        get_storage().update_account_usage(acc.id, quota_delta=1)


def cooldown(account_id: str, reason: str) -> None:
    """Trip an account into cooldown (e.g. on 429 / code=9 / login redirect)."""
    get_storage().cooldown_account(account_id, reason)
