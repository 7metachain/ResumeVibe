"""Thin wrapper around boss-cli for our scraping needs.

We invoke boss-cli as a subprocess so we get its built-in retry / anti-detection
features for free, and isolate the boss API contract.

For each call we:
  1. Pick an account via account_pool
  2. Inject its cookie into BOSS_CLI_CREDENTIAL_PATH env var
  3. Run boss-cli with --json
  4. Detect rate-limit signals and trip the account into cooldown if needed

NOTE (MVP):
  - boss-cli expects a credential file at ~/.config/boss-cli/credential.json by default
  - We write a per-account temp file and point boss-cli at it via env var (if supported by boss-cli)
  - If boss-cli doesn't support custom credential paths, we serialize calls and rotate the file

This file is the single point of contact with boss-cli — if the CLI changes,
all changes happen here.
"""
from __future__ import annotations

import json
import logging
import subprocess
import tempfile
from pathlib import Path
from typing import Any

from tenacity import retry, retry_if_exception_type, stop_after_attempt, wait_exponential

from scraper_service.account_pool import acquire_account, cooldown
from scraper_service.parser import boss_to_job_row

logger = logging.getLogger(__name__)


class BossRateLimitedError(RuntimeError):
    """Raised when boss-cli reports throttling. Triggers account cooldown."""


class BossUnauthenticatedError(RuntimeError):
    """Raised when boss-cli cookies are no longer valid."""


def _run_boss(args: list[str], cookie: dict) -> dict[str, Any]:
    """Run boss-cli with a temporary credential file."""
    with tempfile.TemporaryDirectory() as tmp:
        cred_path = Path(tmp) / "credential.json"
        cred_path.write_text(json.dumps(cookie), encoding="utf-8")

        env = {
            "BOSS_CLI_CREDENTIAL": str(cred_path),
            "PATH": "/usr/local/bin:/usr/bin:/bin",
            "HOME": tmp,
        }
        cmd = ["boss", *args, "--json"]
        proc = subprocess.run(  # noqa: S603
            cmd,
            capture_output=True,
            text=True,
            env=env,
            timeout=60,
            check=False,
        )

        if proc.returncode != 0:
            stderr = proc.stderr.strip()
            if "code" in stderr and "9" in stderr:
                raise BossRateLimitedError(stderr)
            if "login" in stderr.lower() or "auth" in stderr.lower():
                raise BossUnauthenticatedError(stderr)
            raise RuntimeError(f"boss-cli failed: {stderr}")

        try:
            envelope = json.loads(proc.stdout)
        except json.JSONDecodeError as e:
            raise RuntimeError(f"Bad boss-cli output: {proc.stdout[:200]}") from e

        if not envelope.get("ok"):
            raise RuntimeError(f"boss-cli returned not-ok: {envelope}")
        return envelope["data"]


@retry(
    retry=retry_if_exception_type(BossRateLimitedError),
    stop=stop_after_attempt(2),
    wait=wait_exponential(multiplier=10, min=10, max=60),
    reraise=True,
)
def search_jobs(keyword: str, city: str, limit: int = 30) -> list[dict[str, Any]]:
    """Search jobs and return raw items (not yet upserted)."""
    with acquire_account() as acc:
        try:
            data = _run_boss(["search", keyword, "--city", city, "-n", str(limit)], acc.cookie)
        except BossRateLimitedError:
            cooldown(acc.id, f"rate-limited on {keyword}/{city}")
            raise
        except BossUnauthenticatedError:
            cooldown(acc.id, "cookie expired")
            raise

    items = data if isinstance(data, list) else data.get("items", [])
    return [boss_to_job_row(it) for it in items]


def fetch_job_detail(security_id: str) -> dict[str, Any]:
    """Fetch full JD text for a single job by its securityId or encryptJobId."""
    with acquire_account() as acc:
        try:
            data = _run_boss(["detail", security_id], acc.cookie)
        except BossRateLimitedError:
            cooldown(acc.id, f"rate-limited on detail {security_id}")
            raise
        except BossUnauthenticatedError:
            cooldown(acc.id, "cookie expired")
            raise

    return boss_to_job_row(data, with_jd=True)


def scrape_url(url: str) -> dict[str, Any]:
    """Resolve a BOSS job URL to a fully-populated job row.

    Extracts the job ID from the URL, then calls fetch_job_detail.
    """
    import re
    m = re.search(r"/job_detail/([^.]+)\.html", url)
    if not m:
        raise ValueError(f"Unrecognized BOSS URL: {url}")
    return fetch_job_detail(m.group(1))
