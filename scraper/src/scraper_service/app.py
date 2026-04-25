"""FastAPI entrypoint.

Exposes:
    POST /scrape       — on-demand scrape of a single BOSS URL (called by web)
    GET  /health       — liveness + account / scrape stats
    POST /admin/seed   — re-seed scheduled tasks from config.yaml

All endpoints (except /health) require X-API-Key header matching SCRAPER_API_KEY.
"""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, HttpUrl

from scraper_service.boss_client import (
    BossRateLimitedError,
    BossUnauthenticatedError,
    scrape_url,
)
from scraper_service.config import get_settings
from scraper_service.scheduler import seed_tasks, start_scheduler
from scraper_service.storage import get_storage

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_: FastAPI):
    scheduler = start_scheduler()
    logger.info("Scraper service started (scheduler=%s)", get_settings().scheduler_enabled)
    try:
        yield
    finally:
        scheduler.shutdown(wait=False)


app = FastAPI(title="ai-resume scraper", version="0.1.0", lifespan=lifespan)


def require_api_key(x_api_key: str | None = Header(default=None)) -> None:
    if x_api_key != get_settings().scraper_api_key:
        raise HTTPException(status_code=401, detail="Invalid API key")


# ─── Models ────────────────────────────────────────────────────


class ScrapeRequest(BaseModel):
    url: HttpUrl


class ScrapeResponse(BaseModel):
    job_id: str


class HealthResponse(BaseModel):
    ok: bool
    accounts: list[dict]
    jobs_today: int


# ─── Endpoints ─────────────────────────────────────────────────


@app.get("/health", response_model=HealthResponse)
async def health() -> HealthResponse:
    accounts = get_storage().list_active_accounts()
    return HealthResponse(
        ok=True,
        accounts=[
            {
                "label": a["label"],
                "status": a["status"],
                "used_today": a["used_today"],
                "daily_quota": a["daily_quota"],
            }
            for a in accounts
        ],
        jobs_today=0,  # TODO: implement count query
    )


@app.post("/scrape", response_model=ScrapeResponse, dependencies=[Depends(require_api_key)])
async def scrape(req: ScrapeRequest) -> ScrapeResponse:
    """On-demand scrape a single BOSS URL. Used as fallback when user pastes URL."""
    try:
        row = scrape_url(str(req.url))
    except BossRateLimitedError as e:
        raise HTTPException(status_code=429, detail="Rate limited; try again later") from e
    except BossUnauthenticatedError as e:
        raise HTTPException(status_code=503, detail="No valid scraper cookies") from e
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    except Exception as e:
        logger.exception("Scrape failed")
        raise HTTPException(status_code=500, detail=f"Scrape failed: {e}") from e

    job_id = get_storage().upsert_job(row)
    return ScrapeResponse(job_id=job_id)


@app.post("/admin/seed", dependencies=[Depends(require_api_key)])
async def admin_seed() -> dict:
    seed_tasks()
    return {"ok": True}
