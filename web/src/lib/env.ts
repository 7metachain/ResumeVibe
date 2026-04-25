/**
 * Centralized environment variable access with runtime validation.
 *
 * Usage:
 *   import { env } from '@/lib/env';
 *   const url = env.NEXT_PUBLIC_SUPABASE_URL;
 *
 * Server-only vars are NOT included in `publicEnv` and will throw if accessed
 * from a client component. Public (`NEXT_PUBLIC_*`) vars are safe everywhere.
 */
import { z } from 'zod';

const serverSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  // OpenRouter is the default LLM gateway; uses the OpenAI-compatible SDK.
  // Get your key at https://openrouter.ai/keys
  OPENROUTER_API_KEY: z.string().min(1),
  // Model slugs — OpenRouter format: "provider/model-name"
  // See https://openrouter.ai/models for the full list.
  OPENAI_MODEL_DEFAULT: z.string().default('openai/gpt-4o-mini-2024-07-18'),
  OPENAI_MODEL_PREMIUM: z.string().default('openai/gpt-4o-2024-11-20'),
  // Optional: shown in OpenRouter dashboard/rankings
  OPENROUTER_SITE_URL: z.string().url().optional(),
  OPENROUTER_SITE_NAME: z.string().optional(),
  SCRAPER_BASE_URL: z.string().url().optional(),
  SCRAPER_API_KEY: z.string().optional(),
  NEXT_PUBLIC_APP_URL: z.string().url().default('http://localhost:3000'),
});

const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
  NEXT_PUBLIC_APP_URL: z.string().url().default('http://localhost:3000'),
});

type ServerEnv = z.infer<typeof serverSchema>;
type PublicEnv = z.infer<typeof publicSchema>;

let cachedServerEnv: ServerEnv | null = null;
let cachedPublicEnv: PublicEnv | null = null;

function parseServerEnv(): ServerEnv {
  if (cachedServerEnv) return cachedServerEnv;
  const result = serverSchema.safeParse(process.env);
  if (!result.success) {
    console.error('Invalid environment variables:', result.error.flatten().fieldErrors);
    throw new Error('Invalid environment variables — see logs');
  }
  cachedServerEnv = result.data;
  return cachedServerEnv;
}

function parsePublicEnv(): PublicEnv {
  if (cachedPublicEnv) return cachedPublicEnv;
  const result = publicSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  });
  if (!result.success) {
    console.error('Invalid public environment variables:', result.error.flatten().fieldErrors);
    throw new Error('Invalid public environment variables');
  }
  cachedPublicEnv = result.data;
  return cachedPublicEnv;
}

const isServer = typeof window === 'undefined';

export const env: ServerEnv = isServer ? parseServerEnv() : (parsePublicEnv() as ServerEnv);

export const publicEnv: PublicEnv = parsePublicEnv();
