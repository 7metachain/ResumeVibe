/**
 * Prompt: extractAtoms
 * Purpose: Decompose a project's free-text description into 6-dimension atomic facts.
 * Used in: actions/resume.ts:extractAtoms()
 *
 * Critical rule: raw_text MUST preserve user's original wording. LLM only segments and dedupes.
 */
import type { AtomDimension } from '@/types/database';

export const VERSION = '1.0.0';

export interface ExtractAtomsInput {
  projectTitle: string;
  freeText: string;
}

export interface ExtractAtomsOutput {
  atoms: {
    dimension: AtomDimension;
    raw_text: string;
    metric: { value: number; unit: string; baseline?: number } | null;
  }[];
}

export const SCHEMA = {
  name: 'ExtractedAtoms',
  strict: true,
  schema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      atoms: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          properties: {
            dimension: {
              type: 'string',
              enum: ['business', 'goal', 'data_tool', 'method', 'collab', 'outcome', 'reflection'],
            },
            raw_text: { type: 'string' },
            metric: {
              anyOf: [
                {
                  type: 'object',
                  additionalProperties: false,
                  properties: {
                    value: { type: 'number' },
                    unit: { type: 'string' },
                    baseline: { type: 'number' },
                  },
                  required: ['value', 'unit'],
                },
                { type: 'null' },
              ],
            },
          },
          required: ['dimension', 'raw_text', 'metric'],
        },
      },
    },
    required: ['atoms'],
  },
} as const;

export function buildPrompt(input: ExtractAtomsInput): { system: string; user: string } {
  return {
    system: `你是项目原子事实抽取助手。

给定一个项目的自由文本描述，按 6 个维度抽取原子事实：
- business 业务背景（公司/团队遇到什么问题）
- goal 目标 / 假设
- data_tool 数据 / 工具 / 技术栈
- method 方法 / 过程
- collab 协作 / 沟通
- outcome 成果 / 影响（含量化指标）
- reflection 学习 / 反思（可选）

严格要求：
1. raw_text 必须保留用户原话，最多做断句和去重，禁止改写措辞或润色。
2. 一个事实只属于一个维度。同一句话不要重复抽到多个维度。
3. metric 仅在原文有具体数字时填写。禁止编造数字。
4. 抽不到的维度不要出现在数组里（不强制 6 个都有）。`,
    user: `项目标题：${input.projectTitle}\n\n描述：\n${input.freeText}`,
  };
}
