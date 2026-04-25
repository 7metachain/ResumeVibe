"""Map raw boss-cli output to our `jobs` table row schema.

boss-cli `--json` envelope:
    {"ok": true, "schema_version": "1", "data": {...}}

For search results, data is a list of job summaries.
For detail, data is a single job with full JD.
"""
from __future__ import annotations

import re
from typing import Any

SALARY_RE = re.compile(r"(\d+)[\s-]+?(\d+)\s*[Kk]")


def parse_salary(text: str | None) -> tuple[int | None, int | None]:
    """Extract (min, max) monthly salary in K from strings like '20-30K·14薪' or '15K·12薪'."""
    if not text:
        return None, None
    m = SALARY_RE.search(text)
    if m:
        return int(m.group(1)), int(m.group(2))
    single = re.search(r"(\d+)\s*[Kk]", text)
    if single:
        v = int(single.group(1))
        return v, v
    return None, None


def boss_to_job_row(item: dict[str, Any], with_jd: bool = False) -> dict[str, Any]:
    """
    Convert one boss-cli search result item into a `jobs` row dict
    suitable for `storage.upsert_job(...)`.

    Note: search results don't include full JD text — that requires a follow-up
    `boss detail <securityId>` call. Pass `with_jd=True` only if `jd_text` is filled.
    """
    salary_text = item.get("salaryDesc") or item.get("salary") or ""
    salary_min, salary_max = parse_salary(salary_text)

    source_id = (
        item.get("encryptJobId")
        or item.get("securityId")
        or item.get("jobId")
        or item.get("id")
    )
    if not source_id:
        raise ValueError(f"Could not derive source_id from item: {list(item.keys())}")

    source_url = item.get("source_url") or _build_boss_url(source_id)

    row: dict[str, Any] = {
        "source": "boss",
        "source_id": str(source_id),
        "source_url": source_url,
        "title": item.get("jobName") or item.get("title", ""),
        "company": item.get("brandName") or item.get("company", ""),
        "city": item.get("cityName") or item.get("city"),
        "district": item.get("areaDistrict") or item.get("district"),
        "salary_text": salary_text or None,
        "salary_min": salary_min,
        "salary_max": salary_max,
        "exp_text": item.get("jobExperience") or item.get("exp"),
        "degree_text": item.get("jobDegree") or item.get("degree"),
        "tags": item.get("skills") or item.get("tags") or [],
        "boss_jsonb": item,
    }
    if with_jd:
        row["jd_text"] = item.get("postDescription") or item.get("jd_text") or ""

    return row


def _build_boss_url(source_id: str) -> str:
    """BOSS job detail URL pattern. May need to be updated as platform evolves."""
    return f"https://www.zhipin.com/job_detail/{source_id}.html"
