/**
 * Prompt: parseJD
 * Purpose: Extract structured fields from a job description.
 *
 * Result is cached in jobs.jd_parsed_jsonb — same JD never re-parsed.
 */
import type { JdParsed } from '@/types/database';

export const VERSION = '1.0.0';

export interface ParseJdInput {
  jdText: string;
  title?: string;
  company?: string;
}

export type ParseJdOutput = JdParsed;

export const SCHEMA = {
  name: 'ParsedJD',
  strict: true,
  schema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      role: { type: 'string' },
      level: { type: 'string', enum: ['junior', 'mid', 'senior', 'lead'] },
      must_skills: { type: 'array', items: { type: 'string' } },
      nice_skills: { type: 'array', items: { type: 'string' } },
      responsibilities: { type: 'array', items: { type: 'string' } },
      dimension_weights: {
        type: 'object',
        additionalProperties: false,
        properties: {
          business: { type: 'number' },
          goal: { type: 'number' },
          data_tool: { type: 'number' },
          method: { type: 'number' },
          collab: { type: 'number' },
          outcome: { type: 'number' },
          reflection: { type: 'number' },
        },
        required: ['business', 'goal', 'data_tool', 'method', 'collab', 'outcome', 'reflection'],
      },
      red_flags: { type: 'array', items: { type: 'string' } },
    },
    required: [
      'role',
      'level',
      'must_skills',
      'nice_skills',
      'responsibilities',
      'dimension_weights',
      'red_flags',
    ],
  },
} as const;

export function buildPrompt(input: ParseJdInput): { system: string; user: string } {
  return {
    system: `你是 JD 结构化解析助手。

输出字段：
- role: 标准化的岗位名
- level: junior | mid | senior | lead
- must_skills: JD 明确要求的硬技能（不是 nice-to-have）
- nice_skills: 加分项
- responsibilities: 职责要点（每条短句）
- dimension_weights: 6 维度权重（业务/目标/数据工具/方法/协作/成果/反思），和必须为 1.0
  例：纯技术开发岗 method 0.6 + data_tool 0.4 + 其他 0
       运营岗 business 0.5 + collab 0.3 + outcome 0.2
- red_flags: JD 里的危险信号（996/打鸡血/承诺画饼/明显歧视等）

如果 dimension_weights 加起来不是 1.0，重新归一化。`,
    user: `${input.title ? `职位：${input.title}\n` : ''}${input.company ? `公司：${input.company}\n` : ''}\nJD：\n${input.jdText}`,
  };
}
