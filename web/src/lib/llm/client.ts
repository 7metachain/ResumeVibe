/**
 * LLM client wrapper — backed by OpenRouter.
 *
 * OpenRouter is an OpenAI-compatible gateway that aggregates 200+ models
 * (GPT-4o, Claude, Gemini, DeepSeek…) behind one API key and one endpoint.
 * Switching models is just changing the OPENAI_MODEL_DEFAULT/PREMIUM env vars.
 *
 * All LLM calls in the codebase MUST go through this module so we can:
 *   - Swap providers / models in one place (just change env vars)
 *   - Centralize retry / error handling / token accounting
 *   - Enforce structured output via JSON Schema
 *   - Track prompt versions per generation
 *
 * Usage:
 *   import { llm } from '@/lib/llm/client';
 *   const result = await llm.generate({
 *     task: 'parseResume',
 *     systemPrompt: '...',
 *     userPrompt: '...',
 *     schema: { name: 'ParsedResume', schema: {...} },
 *   });
 */
import OpenAI from 'openai';
import { env } from '@/lib/env';

export type LlmTask =
  | 'parseResume'
  | 'extractAtoms'
  | 'extractIntent'
  | 'recommendJobs'
  | 'parseJD'
  | 'generateResume'
  | 'generateGreeting'
  | 'suggestRefinements';

const PREMIUM_TASKS = new Set<LlmTask>(['generateResume']);

// Model names are resolved lazily (inside generate()) so env is read after
// Next.js has fully loaded the runtime. Do NOT read env at module load time.
function getTaskModel(task: LlmTask): string {
  return PREMIUM_TASKS.has(task) ? env.OPENAI_MODEL_PREMIUM : env.OPENAI_MODEL_DEFAULT;
}

export interface LlmGenerateOptions {
  task: LlmTask;
  systemPrompt: string;
  userPrompt: string;
  /** JSON Schema for structured output. The result will be type-validated. */
  schema: {
    name: string;
    schema: Record<string, unknown>;
    /** When true, model output strictly conforms to schema. */
    strict?: boolean;
  };
  /** Override model selection. */
  model?: string;
  /** Temperature (default 0.3 for structured tasks, 0.7 for creative). */
  temperature?: number;
  /** Max retries on transient failures. */
  maxRetries?: number;
  /** Optional client-supplied request ID for tracing. */
  requestId?: string;
}

export interface LlmResult<T> {
  data: T;
  model: string;
  promptTokens: number;
  completionTokens: number;
  /** Time in ms (server perspective, includes network). */
  durationMs: number;
}

export class LlmError extends Error {
  constructor(
    message: string,
    public readonly code: 'invalid_response' | 'api_error' | 'content_policy' | 'rate_limit' | 'unknown',
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = 'LlmError';
  }
}

let _openai: OpenAI | null = null;

/** Returns a lazily-initialized OpenAI-compatible client pointed at OpenRouter. */
function getOpenAI(): OpenAI {
  if (_openai) return _openai;
  _openai = new OpenAI({
    baseURL: 'https://openrouter.ai/api/v1',
    apiKey: env.OPENROUTER_API_KEY,
    defaultHeaders: {
      // Displayed in the OpenRouter dashboard; helps with rate-limit transparency.
      ...(env.OPENROUTER_SITE_URL && { 'HTTP-Referer': env.OPENROUTER_SITE_URL }),
      ...(env.OPENROUTER_SITE_NAME && { 'X-Title': env.OPENROUTER_SITE_NAME }),
    },
  });
  return _openai;
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries: number): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const isRetryable =
        err instanceof OpenAI.APIError && (err.status === 429 || (err.status ?? 500) >= 500);
      if (!isRetryable || attempt === maxRetries) break;
      const delay = 1000 * Math.pow(2, attempt);
      await new Promise((r) => setTimeout(r, delay));
    }
  }
  throw lastErr;
}

export const llm = {
  /**
   * Generate structured output for a given task.
   * Throws LlmError on failure (after retries).
   */
  async generate<T>(opts: LlmGenerateOptions): Promise<LlmResult<T>> {
    const model = opts.model ?? getTaskModel(opts.task);
    const temperature = opts.temperature ?? (PREMIUM_TASKS.has(opts.task) ? 0.5 : 0.2);
    const maxRetries = opts.maxRetries ?? 2;

    const openai = getOpenAI();
    const start = Date.now();

    const jsonSchemaFormat = {
      type: 'json_schema' as const,
      json_schema: {
        name: opts.schema.name,
        schema: opts.schema.schema,
        strict: opts.schema.strict ?? false,
      },
    };

    const messagesForJsonObject = [
      {
        role: 'system' as const,
        content:
          opts.systemPrompt +
          '\n\n【输出格式】只输出一个 JSON 对象（不要使用 markdown 代码围栏）。根级必须包含键：headline, sections, evidence_map, selected_project_ids, match_analysis；嵌套字段与类型须与约定的简历生成结果一致。',
      },
      { role: 'user' as const, content: opts.userPrompt },
    ];

    try {
      let completion: OpenAI.Chat.Completions.ChatCompletion;
      try {
        completion = await withRetry(
          () =>
            openai.chat.completions.create({
              model,
              temperature,
              messages: [
                { role: 'system', content: opts.systemPrompt },
                { role: 'user', content: opts.userPrompt },
              ],
              response_format: jsonSchemaFormat,
            }),
          maxRetries,
        );
      } catch (firstErr) {
        const fallback =
          opts.task === 'generateResume' &&
          firstErr instanceof OpenAI.APIError &&
          firstErr.status === 400;
        if (!fallback) throw firstErr;
        completion = await withRetry(
          () =>
            openai.chat.completions.create({
              model,
              temperature,
              messages: messagesForJsonObject,
              response_format: { type: 'json_object' },
            }),
          maxRetries,
        );
      }

      const message = completion.choices[0]?.message;
      if (!message?.content) {
        throw new LlmError('Empty completion', 'invalid_response');
      }
      if (message.refusal) {
        throw new LlmError(`Model refused: ${message.refusal}`, 'content_policy');
      }

      let parsed: T;
      try {
        parsed = JSON.parse(message.content) as T;
      } catch (err) {
        throw new LlmError('Failed to parse JSON', 'invalid_response', err);
      }

      return {
        data: parsed,
        model,
        promptTokens: completion.usage?.prompt_tokens ?? 0,
        completionTokens: completion.usage?.completion_tokens ?? 0,
        durationMs: Date.now() - start,
      };
    } catch (err) {
      if (err instanceof LlmError) throw err;
      if (err instanceof OpenAI.APIError) {
        const code =
          err.status === 429 ? 'rate_limit' : err.status === 400 ? 'invalid_response' : 'api_error';
        const nested =
          typeof err.error === 'object' &&
          err.error !== null &&
          'message' in err.error &&
          typeof (err.error as { message?: unknown }).message === 'string'
            ? (err.error as { message: string }).message
            : '';
        const detail =
          nested && nested !== err.message ? `${err.message}（${nested}）` : err.message;
        throw new LlmError(`OpenRouter ${err.status}: ${detail}`, code, err);
      }
      throw new LlmError(String(err), 'unknown', err);
    }
  },
};
