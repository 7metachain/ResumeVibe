/**
 * Convenience wrapper that loads a prompt module from the registry,
 * builds the prompt + schema, and dispatches through `llm.generate`.
 *
 * Usage:
 *   const result = await runPrompt('parseResume', { pdfText });
 *   if (!result.ok) handleErr(result.error);
 *   else useData(result.data);
 *
 * Keeps LLM error-handling concentrated in one place so server actions
 * stay short and testable.
 */
import { llm, LlmError, type LlmTask } from './client';
import { PROMPT_REGISTRY, type PromptName } from './prompts';
import { ok, err, type Result } from '@/lib/utils/result';

type PromptInput<N extends PromptName> = Awaited<
  ReturnType<(typeof PROMPT_REGISTRY)[N]>
> extends { buildPrompt: (i: infer I) => unknown }
  ? I
  : never;

type PromptOutput<N extends PromptName> = Awaited<
  ReturnType<(typeof PROMPT_REGISTRY)[N]>
> extends { SCHEMA: { name: string } }
  ? // The structured output type lives next to the prompt as `*Output`;
    // we deliberately keep this loose to avoid a registry-of-types maintenance burden.
    Record<string, unknown>
  : never;

export async function runPrompt<N extends PromptName, T = PromptOutput<N>>(
  name: N,
  input: PromptInput<N>,
): Promise<Result<T>> {
  try {
    const mod = await PROMPT_REGISTRY[name]();
    const { system, user } = mod.buildPrompt(input as never);
    const result = await llm.generate<T>({
      task: name as LlmTask,
      systemPrompt: system,
      userPrompt: user,
      schema: mod.SCHEMA as { name: string; schema: Record<string, unknown>; strict?: boolean },
    });
    return ok(result.data);
  } catch (e) {
    if (e instanceof LlmError) {
      return err(`AI 调用失败：${e.message}`, e.code);
    }
    return err(e instanceof Error ? e.message : String(e));
  }
}
