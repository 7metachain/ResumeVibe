"""APScheduler driver for periodic scraping.

Each (keyword, city) pair lives as a row in `scraper_jobs`. The scheduler
ticks every minute, picks "due" tasks, and runs them sequentially with
generous spacing to stay below per-account quotas.

For MVP we run a single worker process; if throughput becomes an issue,
introduce a queue + workers (RQ / Celery / arq).
"""
from __future__ import annotations

import logging
from datetime import UTC, datetime, timedelta

from apscheduler.schedulers.asyncio import AsyncIOScheduler

from scraper_service.boss_client import (
    BossRateLimitedError,
    BossUnauthenticatedError,
    search_jobs,
)
from scraper_service.config import get_settings, get_task_config
from scraper_service.storage import get_storage

logger = logging.getLogger(__name__)


def seed_tasks() -> None:
    """Insert all (keyword, city) pairs from config.yaml into scraper_jobs."""
    task_config = get_task_config()
    storage = get_storage()
    for kw in task_config.keywords:
        for city in task_config.cities:
            storage.upsert_scheduled_task(kw, city)
    logger.info(
        "Seeded %d tasks (%d keywords x %d cities)",
        len(task_config.keywords) * len(task_config.cities),
        len(task_config.keywords),
        len(task_config.cities),
    )


def run_due_tasks() -> None:
    """Find due tasks and execute them one at a time."""
    storage = get_storage()
    task_config = get_task_config()
    tasks = storage.list_due_tasks()
    if not tasks:
        return
    logger.info("Found %d due tasks", len(tasks))

    for task in tasks:
        keyword = task["keyword"]
        city = task["city"]
        try:
            items = search_jobs(keyword, city, limit=task_config.per_task_limit)
            scraped = 0
            for item in items:
                # Optionally enrich top-N with full JD detail to prime the parseJD cache.
                # For MVP we skip detail fetch (saves quota); detail can be fetched lazily
                # when a user clicks into a job.
                storage.upsert_job(item)
                scraped += 1

            next_run = datetime.now(UTC) + timedelta(seconds=task_config.interval_seconds)
            storage.mark_task_run(task["id"], scraped, next_run.isoformat())
            logger.info("[%s/%s] +%d jobs", city, keyword, scraped)
        except BossRateLimitedError:
            logger.warning("[%s/%s] rate-limited, will retry next tick", city, keyword)
        except BossUnauthenticatedError:
            logger.error("[%s/%s] no valid cookies — please refresh", city, keyword)
        except Exception:
            logger.exception("[%s/%s] failed", city, keyword)


def start_scheduler() -> AsyncIOScheduler:
    settings = get_settings()
    scheduler = AsyncIOScheduler(timezone="UTC")
    if settings.scheduler_enabled:
        scheduler.add_job(run_due_tasks, "interval", minutes=1, max_instances=1)
    scheduler.start()
    return scheduler
