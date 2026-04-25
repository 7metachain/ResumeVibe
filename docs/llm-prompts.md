# LLM Prompt 设计原则

> 所有 prompt 模板存放在 [web/lib/llm/prompts/](../web/lib/llm/prompts/)
> Prompt 是产品的"配方"，必须像代码一样版本化、可测试、可回滚。

## 一、通用约束

### 1. 永远使用结构化输出
- OpenAI: `response_format: { type: 'json_schema', json_schema: { name, schema, strict: true } }`
- 不允许 prompt 输出自由文本（除非是给用户看的最终成品）
- Schema 定义集中在 [web/lib/llm/schemas/](../web/lib/llm/schemas/)

### 2. 禁止幻觉的强约束
- 任何涉及"用户简历内容"的 prompt 必须有这条 system message：
  ```
  你只能基于给定的"原子事实"改写措辞和重新组织内容。
  禁止编造任何用户没有提供的数字、技术栈、公司、动作。
  如果某个事实缺失，输出空字符串或省略对应字段，不要补充。
  ```
- 输出必须包含 `evidence_map`，记录每个 bullet 引用的 `atom_id`

### 3. 提示词版本化
- 每个 prompt 文件 export `VERSION` 常量
- 写入数据库的 LLM 输出（如 `resumes.content_jsonb`）必须附带 `prompt_version`
- 重大修改 → 提升 version，旧数据保留可回放

### 4. 模型选择策略

| 任务 | 默认模型 | 备选 | 理由 |
|---|---|---|---|
| parseResume | gpt-4o-mini | DeepSeek | 结构化任务，对模型要求不高 |
| extractAtoms | gpt-4o-mini | | 同上 |
| extractIntent | gpt-4o-mini | | 短文本理解 |
| recommendJobs | gpt-4o-mini | | 列表生成 |
| parseJD | gpt-4o-mini | | 结构化抽取 |
| generateResume | **gpt-4o** | gpt-4o-mini | 质量优先，调用次数少 |
| generateGreeting | gpt-4o-mini | | 短文案 |

模型映射统一在 [web/lib/llm/client.ts](../web/lib/llm/client.ts) 配置，业务代码用语义名（如 `'resume_generation'`）调用。

## 二、Prompt 列表

### parseResume
**输入**：PDF 抽取的纯文本
**输出**：
```ts
{
  basics: { name, email, phone, headline, links: [] },
  experiences: [{ title, company, start, end, bullets: [] }],
  projects: [{ title, summary, role, tech: [], links: [] }],
  skills: []
}
```
**关键要点**：
- 项目部分**不要尝试抽取原子事实**（PDF 信息密度不够），只抽 title/summary
- 时间格式统一为 `YYYY-MM`，不行就给原文

### extractAtoms
**输入**：单个项目的自由文本（用户校对页里写的或访谈得到的）
**输出**：6 维度原子事实数组
```ts
[
  { dimension: 'business', raw_text, metric? },
  { dimension: 'goal', raw_text },
  ...
]
```
**关键要点**：
- 严格保留 `raw_text` 为用户原话（最多做去重和断句）
- `metric` 只在原文有数字时才提取，禁止编造

### extractIntent
**输入**：用户对 1-2 个意图问题的回答
**输出**：`intents` 表的字段子集

### recommendJobs
**输入**：`{atoms_summary, intent}`（不要传完整 atoms，太长）
**输出**：5 个推荐岗位
```ts
[
  {
    role: '数据分析师',
    type: 'high_match' | 'cross_field' | 'stretch',
    match_score: 0.85,
    why: "你的 RFM 分析项目和这个岗位高度契合",
    suggested_keywords: ['SQL', 'Python', '用户分群']
  }
]
```
**关键要点**：
- `why` 必须引用用户具体的项目/经历（不能空话"你能力很强"）
- v1.5 接入 jobs 表后，`role` 升级为具体的 `job_id`

### parseJD
**输入**：JD 全文
**输出**：
```ts
{
  role: string,
  level: 'junior'|'mid'|'senior'|'lead',
  must_skills: string[],
  nice_skills: string[],
  responsibilities: string[],
  dimension_weights: {
    business: 0.2,
    method: 0.5,
    data_tool: 0.3,
    collab: 0.0,
    outcome: 0.0
  },  // 6 维度权重，和为 1
  red_flags: string[]  // 加班/996/打鸡血等
}
```
**关键要点**：
- 结果缓存到 `jobs.jd_parsed_jsonb`，全平台共享
- 同 JD 永不重复 parse

### generateResume（最关键）
**输入**：
```ts
{
  user_profile: { ... },
  user_atoms: [{ atom_id, dimension, raw_text, metric }],
  user_experiences: [...],
  user_projects: [{ id, title, summary, atom_ids: [] }],
  jd_parsed: { ... },
  user_intent: { ... }
}
```
**输出**：
```ts
{
  headline: string,  // 一句话定位
  sections: [
    {
      type: 'experience' | 'project' | 'skill',
      ref_id: uuid,  // 指向原始 experience/project
      bullets: [
        { id: 'b1', text: string, evidence_atom_ids: [uuid] }
      ]
    }
  ],
  evidence_map: { 'b1': [atom_id, ...] },  // 冗余便于查询
  selected_project_ids: [uuid],
  match_analysis: {
    coverage_score: 0.78,  // 覆盖了多少 must_skills
    weak_points: string[]  // 哪些 JD 要求没覆盖到
  }
}
```
**关键要点**：
- 系统提示词强调"每条 bullet 必须 evidence_atom_ids 非空"
- match_analysis 给前端做"匹配度可视化"
- 不直接渲染，前端基于此 JSON 用模板渲染

### generateGreeting
**输入**：`{user_headline, jd_parsed, top_evidence_atoms: [3 个最相关的]}`
**输出**：2-3 个 30-50 字的招呼语候选

## 三、错误处理与降级

### LLM 调用失败
- 重试策略：指数退避 1s → 2s → 4s，最多 3 次
- 都失败 → 返回友好错误 + Sentry 上报，**永不静默失败**

### 结构化输出失败（schema 验证不过）
- 自动重试一次
- 仍失败 → 标记任务失败，不写入数据库
- 用户看到"AI 生成失败，请重试或报告问题"按钮

### 触发 OpenAI 内容策略
- 极少发生，但要捕获 → 标记 `content_policy_blocked` 让用户知道

## 四、本地测试

每个 prompt 在 [web/lib/llm/prompts/__tests__/](../web/lib/llm/prompts/__tests__/) 下有 fixture 和"快照测试"：
- `fixture.input.json` 输入
- `fixture.expected.json` 期望输出（人工审核过）
- 改 prompt 后跑测试，看输出是否符合预期

```bash
cd web && npm run test:prompts
```
