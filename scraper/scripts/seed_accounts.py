"""Seed scraper_accounts table from boss-cli credential files.

Run after manually logging into BOSS with each account:
    boss login --cookie-source chrome   # for account 1
    cp ~/.config/boss-cli/credential.json /tmp/main.json
    # repeat for backup1, backup2 in different browser profiles

    python scripts/seed_accounts.py main /tmp/main.json
    python scripts/seed_accounts.py backup1 /tmp/backup1.json
    python scripts/seed_accounts.py backup2 /tmp/backup2.json
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

# Allow running from project root: `python scripts/seed_accounts.py ...`
sys.path.insert(0, str(Path(__file__).parent.parent / "src"))

from scraper_service.storage import get_storage  # noqa: E402


def main() -> None:
    if len(sys.argv) < 3:
        print("Usage: seed_accounts.py <label> <credential.json>")
        sys.exit(1)

    label = sys.argv[1]
    cred_path = Path(sys.argv[2])
    cookie = json.loads(cred_path.read_text(encoding="utf-8"))

    # Use service-role client directly to upsert
    storage = get_storage()
    storage._client.table("scraper_accounts").upsert(
        {
            "label": label,
            "cookie_jsonb": cookie,
            "status": "active",
            "daily_quota": 200,
            "used_today": 0,
            "cookie_refreshed_at": "now()",
        },
        on_conflict="label",
    ).execute()
    print(f"OK: account '{label}' seeded")


if __name__ == "__main__":
    main()
