/**
 * Prompt: generateResume
 * Purpose: Produce a JD-tailored resume by selecting + rewriting from atomic facts.
 *
 * THIS IS THE MOST CRITICAL PROMPT IN THE SYSTEM.
 * Any change here must be tested against fixtures and reviewed manually.
 *
 * Anti-hallucination strategy:
 *   - Every bullet MUST cite at least one atom_id in evidence_atom_ids
 *   - Numbers in bullets MUST come from atoms.metric (verified post-hoc)
 *   - If a JD requirement has no matching atom, list it in match_analysis.weak_points
 *     instead of inventing experience
 */
import type { JdParsed, ResumeContent } from '@/types/database';

export const VERSION = '1.0.0';

export interface GenerateResumeInput {
  user_profile: {
    name: string;
    headline: string;
    skills: string[];
  };
  user_atoms: {
    atom_id: string;
    project_id: string;
    dimension: string;
    raw_text: string;
    metric: { value: number; unit: string } | null;
  }[];
  user_experiences: {
    id: string;
    title: string;
    company: string;
    start_date: string;
    end_date: string;
    bullets: string[];
  }[];
  user_projects: {
    id: string;
    title: string;
    summary: string;
    atom_ids: string[];
  }[];
  jd_parsed: JdParsed;
  user_intent: {
    cross_tolerance: 'low' | 'medium' | 'high';
    notes?: string;
  };
}

export type GenerateResumeOutput = ResumeContent;

export const SCHEMA = {
  name: 'GeneratedResume',
  // OpenRouter / many providers reject `json_schema` + strict:true on large schemas; strict false keeps structured mode usable.
  strict: false,
  schema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      headline: { type: 'string' },
      sections: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          properties: {
            type: { type: 'string', enum: ['experience', 'project', 'skill', 'education'] },
            ref_id: { type: 'string' },
            title: { type: 'string' },
            bullets: {
              type: 'array',
              items: {
                type: 'object',
                additionalProperties: false,
                properties: {
                  id: { type: 'string' },
                  text: { type: 'string' },
                  evidence_atom_ids: { type: 'array', items: { type: 'string' } },
                },
                required: ['id', 'text', 'evidence_atom_ids'],
              },
            },
          },
          required: ['type', 'ref_id', 'title', 'bullets'],
        },
      },
      evidence_map: {
        type: 'object',
        additionalProperties: { type: 'array', items: { type: 'string' } },
      },
      selected_project_ids: { type: 'array', items: { type: 'string' } },
      match_analysis: {
        type: 'object',
        additionalProperties: false,
        properties: {
          coverage_score: { type: 'number' },
          weak_points: { type: 'array', items: { type: 'string' } },
        },
        required: ['coverage_score', 'weak_points'],
      },
    },
    required: ['headline', 'sections', 'evidence_map', 'selected_project_ids', 'match_analysis'],
  },
} as const;

export function buildPrompt(input: GenerateResumeInput): { system: string; user: string } {
  return {
    system: `你是简历定制专家。给定用户的"原子事实库"和目标 JD，你要：

1. 挑选 3-5 个最相关的项目（selected_project_ids）
2. 改写每条 bullet 让它针对 JD 的 must_skills 和 dimension_weights
3. 写一句新的 headline 体现用户与该 JD 的匹配
4. 输出 match_analysis 评估匹配度

【绝对禁止】（违反任意一条会导致整个输出被拒绝）
- 编造任何用户素材里没有的数字、技术栈、公司、动作
- 把 bullet 的 evidence_atom_ids 留空 —— 每个 bullet 必须引用至少 1 个 atom_id
- 把 atom 里没有的指标当作"真实数据"写进 bullet
- 改写 atom 的 raw_text 时改变其事实含义（润色措辞 OK，改变数字/对象/范围 NOT OK）

【写作要求】
- 用动词开头（"主导/构建/优化/分析/..."）
- 数字必须来自 atom.metric，没有就不要写百分比
- 每条 bullet 一行（< 30 字），STAR 简化版
- 优先用 JD must_skills 里的关键词

【match_analysis】
- coverage_score = 命中的 must_skills 数 / 总数（0-1 浮点）
- weak_points 列出用户素材里"完全没有"的 must_skills，让用户知道差距`,
    user: JSON.stringify(input, null, 2),
  };
}
