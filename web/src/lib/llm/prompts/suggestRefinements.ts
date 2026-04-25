/**
 * Prompt: suggestRefinements
 * Purpose: Scan the user's just-imported resume and propose 5-8 high-leverage
 *          follow-up questions / additions that will materially improve future
 *          AI-generated resumes.
 *
 * Why this matters: PDF parsing gives us coarse bullets like "负责数据分析"
 * with no numbers, no specific tools, no business context. The AI generation
 * step then has nothing to tailor against. This prompt is the cheapest way to
 * close that gap before generation — no multi-turn dialog needed.
 */

export const VERSION = '1.0.0';

export interface SuggestRefinementsInput {
  experiences: {
    id: string;
    title: string;
    company: string;
    bullets: string[];
  }[];
  projects: {
    id: string;
    title: string;
    summary: string;
    role: string;
    tech: string[];
  }[];
}

export interface RefinementSuggestion {
  /** Stable target identifier the UI uses to deep-link.
   *  Format: "exp:<id>" or "proj:<id>" or "profile" */
  target: string;
  target_label: string;
  /** Short category for color/icon: 数字 / 工具 / 协作 / 成果 / 其他 */
  kind: 'number' | 'tool' | 'collab' | 'outcome' | 'other';
  /** The follow-up question shown to the user. */
  question: string;
  /** One-line example of a great answer the user could give. */
  example?: string;
}

export interface SuggestRefinementsOutput {
  suggestions: RefinementSuggestion[];
  /** Big-picture observation, e.g. "整体素材偏轻量，建议补 3-5 个量化数据". */
  overall_note: string;
}

export const SCHEMA = {
  name: 'RefinementSuggestions',
  strict: true,
  schema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      suggestions: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          properties: {
            target: { type: 'string' },
            target_label: { type: 'string' },
            kind: {
              type: 'string',
              enum: ['number', 'tool', 'collab', 'outcome', 'other'],
            },
            question: { type: 'string' },
            example: { type: 'string' },
          },
          required: ['target', 'target_label', 'kind', 'question', 'example'],
        },
      },
      overall_note: { type: 'string' },
    },
    required: ['suggestions', 'overall_note'],
  },
} as const;

export function buildPrompt(input: SuggestRefinementsInput): { system: string; user: string } {
  return {
    system: `你是一名简历素材深挖教练。

用户刚刚导入了一份简历，但 PDF 解析的素材通常很"瘦"——bullet 没数字、项目没技术栈、协作角色不清晰。
你的任务：扫描这份素材，挑出 5-8 个最有价值的追问，让用户用 1-2 句话补充。

【追问的优先级】
1. number  - bullet 缺少量化指标（"提升了 X%" 比 "提升了" 好太多）
2. tool    - 项目缺少具体技术栈/工具
3. outcome - 经历只写了"做了什么"没写"产生什么结果"
4. collab  - 没说团队规模、协作角色
5. other   - 其他空白

【格式约束】
- target 必须是 "exp:<id>" / "proj:<id>" / "profile"
- target_label 用人类可读，如 "字节跳动 · 后端工程师"
- question 用第二人称、直接问，30 字内，不要套话
- example 给一个理想答案的范例，让用户秒懂要写什么
- overall_note 一句话概括整体素材的强弱

【禁止】
- 一段经历不要追问超过 2 个问题（避免轰炸）
- 不要追问已经回答过的（如 bullet 里已有数字就不要再问数字）
- 不要追问个人隐私（薪资、年龄、家庭）
- 如果素材已经很饱满，suggestions 可以少给（甚至 0 个），不要为凑数硬挑`,
    user: JSON.stringify(input, null, 2),
  };
}
