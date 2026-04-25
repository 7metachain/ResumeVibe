/**
 * Prompt: generateGreeting
 * Purpose: Generate 2-3 short opening message candidates for BOSS chat.
 */
import type { JdParsed } from '@/types/database';

export const VERSION = '1.0.0';

export interface GenerateGreetingInput {
  user_headline: string;
  jd_parsed: JdParsed;
  top_evidence: { raw_text: string; metric: { value: number; unit: string } | null }[];
}

export interface GenerateGreetingOutput {
  candidates: string[];
}

export const SCHEMA = {
  name: 'GeneratedGreeting',
  strict: true,
  schema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      candidates: { type: 'array', items: { type: 'string' } },
    },
    required: ['candidates'],
  },
} as const;

export function buildPrompt(input: GenerateGreetingInput): { system: string; user: string } {
  return {
    system: `你是 BOSS 直聘打招呼语生成助手。

生成 3 条招呼语候选：每条 30-50 字，自然不油腻，自然引用用户的 1 个匹配点。

格式：
"您好，我是 [headline]。看到岗位需要 [must_skill]，我之前 [具体经历]，希望聊聊。"

禁止：
- 套话开头（"很荣幸"/"特别向往"等）
- 编造用户没有的经历
- 超过 50 字`,
    user: `用户定位：${input.user_headline}\n\n岗位关键要求：${input.jd_parsed.must_skills.slice(0, 3).join(', ')}\n\n用户最匹配的经历：\n${input.top_evidence.map((e, i) => `${i + 1}. ${e.raw_text}`).join('\n')}`,
  };
}
