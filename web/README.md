# web — Next.js 主前后端

> 顶层文档见 [../README.md](../README.md) 和 [../ARCHITECTURE.md](../ARCHITECTURE.md)。

## 技术栈

- Next.js 16 (App Router) + React 19
- TypeScript
- Tailwind CSS v4 (CSS-first config in `globals.css`)
- Supabase (Postgres + Auth + Storage)
- OpenAI (gpt-4o-mini / gpt-4o)
- @react-pdf/renderer + pdf-parse-fork

## 目录结构

```
src/
├── app/                          # App Router pages
│   ├── (auth)/login/             # 登录页（路由组，不在 app layout 下）
│   ├── auth/callback/            # Magic link 回调
│   ├── (app)/                    # 已登录用户路由组（共享 nav）
│   │   ├── layout.tsx            # 鉴权 guard + 顶部导航
│   │   ├── dashboard/            # 看板（Step 7）
│   │   ├── onboarding/           # 素材入库 + 校对 + 意图（Step 2）
│   │   ├── jobs/                 # 岗位市场（Step 3）
│   │   ├── generate/             # 简历生成结果与编辑（Step 4）
│   │   └── applications/         # 投递追踪（Step 6）
│   ├── p/[slug]/                 # 公开作品集页（Step 4）
│   ├── api/                      # Route handlers
│   │   ├── pdf/[resumeId]/       # PDF 下载
│   │   ├── og/[slug]/            # 动态 OG 图
│   │   └── scrape/               # 转发到 scraper service
│   ├── layout.tsx                # 根布局
│   ├── page.tsx                  # 落地页
│   └── globals.css
├── components/
│   ├── ui/                       # 基础 UI 元件（button/input/card...）
│   ├── layout/                   # 布局组件
│   ├── resume/                   # 简历相关（Editor 等）
│   ├── jobs/                     # 岗位卡片、筛选器
│   ├── portfolio/                # 主题组件
│   └── kanban/                   # 看板
├── actions/                      # Server Actions
│   ├── auth.ts                   # sendMagicLink, signOut
│   ├── resume.ts                 # parseResume, generateResume, updateResume
│   ├── intent.ts                 # saveIntent, recommendJobs
│   ├── jobs.ts                   # searchJobs, getJob, requestScrape
│   ├── application.ts            # markApplied, updateStatus
│   └── portfolio.ts              # publishPortfolio
├── lib/                          # 三方依赖封装层
│   ├── env.ts                    # 环境变量校验
│   ├── supabase/                 # server / client / middleware
│   ├── llm/
│   │   ├── client.ts             # 统一 LLM 调用入口
│   │   ├── prompts/              # 每个任务一个文件，含 SCHEMA + buildPrompt + VERSION
│   │   └── schemas/              # 共享 JSON Schema 片段
│   ├── scraper/client.ts         # 调 Python 抓取服务
│   ├── pdf/                      # @react-pdf/renderer 封装
│   └── utils/                    # cn, result 等
├── types/
│   └── database.ts               # Supabase Database type
└── middleware.ts                 # 在仓库根目录，不在 src/

supabase/
└── migrations/                   # SQL migrations
    └── 0001_init.sql
```

## 本地开发

```bash
# 1. 安装依赖
npm install

# 2. 配置环境
cp .env.example .env.local        # 填入密钥

# 3. 跑 migration（首次或 schema 变更后）
npx supabase link --project-ref <your-ref>
npx supabase db push

# 4. 启动
npm run dev                       # http://localhost:3000
```

## 编码规范

### lib 封装原则
- 业务代码（`actions/`、`app/`、`components/`）**禁止**直接 import 三方 SDK
- OpenAI → `import { llm } from '@/lib/llm/client'`
- Supabase → `import { createClient } from '@/lib/supabase/server'`（或 `client`）
- Scraper → `import { scraper } from '@/lib/scraper/client'`

### Server Action 规范
- 文件以 `'use server'` 开头
- 返回 `Result<T>` 类型（`@/lib/utils/result`），不抛异常给 UI
- 入参用 zod 校验
- 业务流程编排在 action 里，原子操作下沉到 lib

### 路由组
- `(auth)` —— 公开但不显示 app nav（登录、注册等）
- `(app)` —— 必须登录，共享顶部导航（查 user，未登录 redirect）
- 无路由组 —— 公开页面（落地页、作品集 `/p/[slug]`）

### 数据 fetch
- **优先 Server Component** 直接 await `createClient()` 查询
- Server Action 用于"写"和需要登录态的"读改写"
- Client Component 只在确实需要交互时才用，并用 `createClient()` from `@/lib/supabase/client`

### TypeScript
- 严禁 `any`。不知道写 `unknown` + 类型守卫。
- DB 操作走 typed client（`Database` 泛型），保证 row 类型自动推断
- LLM 输出用 prompt 模块导出的 `*Output` 类型

## 测试（v2 添加）

```bash
npm run test            # 单元测试
npm run test:prompts    # LLM prompt 快照测试
```

## 参考

- [docs/data-model.md](../docs/data-model.md) — DB schema 详情
- [docs/llm-prompts.md](../docs/llm-prompts.md) — Prompt 设计原则
- [docs/scraper-runbook.md](../docs/scraper-runbook.md) — 抓取运维
