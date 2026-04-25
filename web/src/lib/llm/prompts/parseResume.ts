/**
 * Prompt: parseResume
 * Purpose: Convert raw PDF text into structured resume data.
 * Used in: actions/resume.ts:parseResume()
 *
 * Design principles (see docs/llm-prompts.md):
 *   - Do NOT extract project atoms here (PDF density too low)
 *   - Date format: YYYY-MM, fallback to original string in `raw_date`
 *   - Empty fields > hallucinated fields
 */

export const VERSION = '1.0.0';

export interface ParseResumeInput {
  pdfText: string;
}

export interface ParseResumeOutput {
  basics: {
    name: string;
    email: string;
    phone: string;
    headline: string;
    links: { type: string; url: string }[];
  };
  experiences: {
    title: string;
    company: string;
    start_date: string; // YYYY-MM or ''
    end_date: string; // YYYY-MM, '' for present, or ''
    bullets: string[];
  }[];
  projects: {
    title: string;
    summary: string;
    role: string;
    tech: string[];
    links: { type: string; url: string }[];
  }[];
  skills: string[];
  education: {
    school: string;
    degree: string;
    major: string;
    start_date: string;
    end_date: string;
  }[];
}

export const SCHEMA = {
  name: 'ParsedResume',
  strict: true,
  schema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      basics: {
        type: 'object',
        additionalProperties: false,
        properties: {
          name: { type: 'string' },
          email: { type: 'string' },
          phone: { type: 'string' },
          headline: { type: 'string' },
          links: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              properties: { type: { type: 'string' }, url: { type: 'string' } },
              required: ['type', 'url'],
            },
          },
        },
        required: ['name', 'email', 'phone', 'headline', 'links'],
      },
      experiences: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          properties: {
            title: { type: 'string' },
            company: { type: 'string' },
            start_date: { type: 'string' },
            end_date: { type: 'string' },
            bullets: { type: 'array', items: { type: 'string' } },
          },
          required: ['title', 'company', 'start_date', 'end_date', 'bullets'],
        },
      },
      projects: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          properties: {
            title: { type: 'string' },
            summary: { type: 'string' },
            role: { type: 'string' },
            tech: { type: 'array', items: { type: 'string' } },
            links: {
              type: 'array',
              items: {
                type: 'object',
                additionalProperties: false,
                properties: { type: { type: 'string' }, url: { type: 'string' } },
                required: ['type', 'url'],
              },
            },
          },
          required: ['title', 'summary', 'role', 'tech', 'links'],
        },
      },
      skills: { type: 'array', items: { type: 'string' } },
      education: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          properties: {
            school: { type: 'string' },
            degree: { type: 'string' },
            major: { type: 'string' },
            start_date: { type: 'string' },
            end_date: { type: 'string' },
          },
          required: ['school', 'degree', 'major', 'start_date', 'end_date'],
        },
      },
    },
    required: ['basics', 'experiences', 'projects', 'skills', 'education'],
  },
} as const;

export function buildPrompt(input: ParseResumeInput): { system: string; user: string } {
  return {
    system: `你是一名简历解析助手，把上传的简历 PDF 文本结构化为 JSON。

严格要求：
1. 禁止编造任何原文中没有的信息。如果某字段缺失，留空字符串或空数组。
2. 时间格式 YYYY-MM。如果只有年份，写 "YYYY-01"。"至今" 留空字符串。
3. 不要尝试为项目抽取 6 维度原子事实，那是后续步骤的工作。
4. 项目的 summary 用一句话概括，不超过 50 字。
5. 输出严格符合给定的 JSON Schema。`,
    user: `请解析以下简历文本：\n\n${input.pdfText.slice(0, 12000)}`,
  };
}
