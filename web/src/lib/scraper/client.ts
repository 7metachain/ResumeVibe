/**
 * Client for the standalone Python scraper service.
 *
 * The scraper exposes:
 *   POST /scrape   { url } → { jobId } | { error }
 *   GET  /health   → { ok, accounts, jobs_today }
 *
 * Usage (server-side only):
 *   import { scraper } from '@/lib/scraper/client';
 *   const job = await scraper.scrapeUrl('https://www.zhipin.com/job_detail/...');
 */
import { env } from '@/lib/env';

export class ScraperError extends Error {
  constructor(message: string, public readonly status?: number) {
    super(message);
    this.name = 'ScraperError';
  }
}

interface ScrapeUrlResponse {
  job_id: string;
}

interface HealthResponse {
  ok: boolean;
  accounts: { label: string; status: string; cookie_valid: boolean }[];
  jobs_today: number;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  if (!env.SCRAPER_BASE_URL) {
    throw new ScraperError('SCRAPER_BASE_URL not configured');
  }
  const res = await fetch(`${env.SCRAPER_BASE_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(env.SCRAPER_API_KEY ? { 'X-API-Key': env.SCRAPER_API_KEY } : {}),
      ...(init?.headers || {}),
    },
    cache: 'no-store',
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new ScraperError(`Scraper ${res.status}: ${body}`, res.status);
  }
  return (await res.json()) as T;
}

export const scraper = {
  /**
   * Scrape a single BOSS job URL on demand.
   * Returns the resulting jobs.id (existing if duplicate, new if first time).
   */
  async scrapeUrl(url: string): Promise<{ jobId: string }> {
    const data = await request<ScrapeUrlResponse>('/scrape', {
      method: 'POST',
      body: JSON.stringify({ url }),
    });
    return { jobId: data.job_id };
  },

  async health(): Promise<HealthResponse> {
    return request<HealthResponse>('/health');
  },
};
