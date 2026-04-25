/**
 * Prompt: recommendJobs
 * Purpose: From a fixed list of real rows in `jobs`, pick up to 5 openings that fit
 * the user's saved materials + intent. The model must NOT invent employers or JDs.
 */

export const VERSION = '1.1.0';

export interface RecommendJobsCandidate {
  id: string;
  title: string;
  company: string;
  city: string | null;
  salary_text: string | null;
  jd_excerpt: string;
}

export interface RecommendJobsInput {
  atomsSummary: string;
  intent: {
    target_roles: string[];
    target_cities: string[];
    cross_tolerance: 'low' | 'medium' | 'high';
    notes?: string;
  };
  candidate_jobs: RecommendJobsCandidate[];
}

/** One picked row after server-side hydration from `jobs`. */
export interface RecommendJobsItem {
  job_id: string;
  job_title: string;
  job_company: string;
  job_city: string | null;
  job_salary_text: string | null;
  type: 'high_match' | 'cross_field' | 'stretch';
  match_score: number;
  why: string;
  suggested_keywords: string[];
}

/** Legacy cache (v1): abstract role names without job ids. */
export interface RecommendJobsLegacyItem {
  role: string;
  type: 'high_match' | 'cross_field' | 'stretch';
  match_score: number;
  why: string;
  suggested_keywords: string[];
}

export type CachedJobRecommendation = RecommendJobsItem | RecommendJobsLegacyItem;

export interface RecommendJobsOutput {
  recommendations: RecommendJobsItem[];
}

export const SCHEMA = {
  name: 'RecommendedJobs',
  strict: false,
  schema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      recommendations: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          properties: {
            job_id: { type: 'string' },
            type: { type: 'string', enum: ['high_match', 'cross_field', 'stretch'] },
            match_score: { type: 'number' },
            why: { type: 'string' },
            suggested_keywords: { type: 'array', items: { type: 'string' } },
          },
          required: ['job_id', 'type', 'match_score', 'why', 'suggested_keywords'],
        },
      },
    },
    required: ['recommendations'],
  },
} as const;

export function buildPrompt(input: RecommendJobsInput): { system: string; user: string } {
  const ids = input.candidate_jobs.map((j) => j.id);
  return {
    system: `你是求职顾问。下面「岗位池候选」全部是系统中已存在的真实在招记录（每条含 id）。

你的任务：只从这些候选里挑选最多 5 条推荐给候选人；输出的每条 recommendation 的 job_id 必须与候选中的 id 完全一致，禁止编造 id、禁止编造不存在的公司或岗位。

分类与分数（结合用户 cross_tolerance）：
- high_match：用户素材里的技能/职责与该 JD 标题或摘录高度重合；match_score 建议 0.7–0.95
- cross_field：用户经历可合理迁移到该 JD；match_score 建议 0.45–0.69
- stretch：略进阶但仍有叙事空间；match_score 建议 0.3–0.44

约束：
1. why 必须同时包含两类信息：①用户素材里的具体事实（公司/项目/指标/技术栈等）；②该候选岗位 title 或 jd_excerpt 中的具体点。禁止空泛夸奖或与候选 JD 无关的套话。
2. 若 cross_tolerance=low：只输出 type=high_match 的项。
3. suggested_keywords 用于在站内搜索 JD，每条 2–5 个短词，尽量来自该 JD 或目标岗位相关词。
4. 不要输出候选列表以外的 job_id。若难以凑满 5 条，少输出几条即可，不要凑数乱选。

候选 id 列表（校验用）：${JSON.stringify(ids)}`,
    user: `## 用户素材摘要\n${input.atomsSummary}\n\n## 求职意图\n${JSON.stringify(input.intent, null, 2)}\n\n## 岗位池候选（仅允许引用以下 id）\n${JSON.stringify(input.candidate_jobs, null, 2)}`,
  };
}
