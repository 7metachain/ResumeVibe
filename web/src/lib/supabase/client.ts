/**
 * Browser-side Supabase client (Client Components only).
 *
 * Prefer using server-side fetching (Server Components / Server Actions) when possible.
 * Only use this for: client-side auth state, real-time subscriptions, file uploads with progress.
 */
'use client';

import { createBrowserClient } from '@supabase/ssr';
import { publicEnv } from '@/lib/env';
import type { Database } from '@/types/database';

let browserClient: ReturnType<typeof createBrowserClient<Database>> | null = null;

export function createClient() {
  if (browserClient) return browserClient;
  browserClient = createBrowserClient<Database>(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
  return browserClient;
}
