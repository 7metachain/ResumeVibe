"""ai-resume scraper service.

Modules:
    config       — pydantic-settings env + yaml loader
    storage      — supabase client wrapper (writes jobs / reads accounts)
    boss_client  — thin wrapper around boss-cli with retries + parsing
    account_pool — account selection & quota tracking
    scheduler    — APScheduler driver for periodic scraping
    parser       — boss-cli JSON → jobs table row mapping
    app          — FastAPI entrypoint (HTTP API)
"""
__version__ = "0.1.0"
