/**
 * Prompt: extractIntent
 * Purpose: Parse user's free-form answer to intent questions into structured fields.
 */

export const VERSION = '1.0.0';

export interface ExtractIntentInput {
  /** User's answer to "你最想去什么类型的公司、做什么岗位？" */
  goalAnswer: string;
  /** User's answer to "你能接受跨多远的转行？" */
  toleranceAnswer?: string;
}

export interface ExtractIntentOutput {
  target_roles: string[];
  target_cities: string[];
  salary_min: number | null;
  salary_max: number | null;
  cross_tolerance: 'low' | 'medium' | 'high';
  exclude_companies: string[];
  notes: string;
}

export const SCHEMA = {
  name: 'ExtractedIntent',
  strict: true,
  schema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      target_roles: { type: 'array', items: { type: 'string' } },
      target_cities: { type: 'array', items: { type: 'string' } },
      salary_min: { anyOf: [{ type: 'integer' }, { type: 'null' }] },
      salary_max: { anyOf: [{ type: 'integer' }, { type: 'null' }] },
      cross_tolerance: { type: 'string', enum: ['low', 'medium', 'high'] },
      exclude_companies: { type: 'array', items: { type: 'string' } },
      notes: { type: 'string' },
    },
    required: [
      'target_roles',
      'target_cities',
      'salary_min',
      'salary_max',
      'cross_tolerance',
      'exclude_companies',
      'notes',
    ],
  },
} as const;

export function buildPrompt(input: ExtractIntentInput): { system: string; user: string } {
  return {
    system: `你是求职意图抽取助手。

把用户的自由回答解析成结构化字段：
- target_roles: 想投的岗位类型（如 ['前端工程师', '全栈工程师']）
- target_cities: 城市（中文，如 ['杭州', '上海']）
- salary_min/max: 月薪 K 数。如未提及留 null。
- cross_tolerance: 转行容忍度（low=只想做老本行 / medium=愿意尝试相邻岗位 / high=愿意大跨界）
- exclude_companies: 不去的公司
- notes: 其他信息（如远程/外企偏好等）

如果信息缺失，留空数组或 null，不要编造。`,
    user: `用户回答 1（目标）：${input.goalAnswer}\n\n用户回答 2（容忍度）：${input.toleranceAnswer ?? '未回答'}`,
  };
}
