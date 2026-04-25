# 系统架构

## 一、模块划分

```
┌──────────────────────────────────────────────────────────────────┐
│                          用户浏览器                              │
└──────────────────────────────────────────────────────────────────┘
                               │ HTTPS
                               ▼
┌──────────────────────────────────────────────────────────────────┐
│                     Next.js 14 (Vercel)                          │
│  ┌────────────────┐  ┌────────────────┐  ┌──────────────────┐    │
│  │  Server Comp   │  │ Server Actions │  │  Route Handlers  │    │
│  │   (RSC 渲染)   │  │  (业务写操作)  │  │   (PDF / OG /    │    │
│  │                │  │                │  │   Scrape Proxy)  │    │
│  └────────┬───────┘  └────────┬───────┘  └────────┬─────────┘    │
│           └────────────┬──────┴───────────────────┘              │
│                        ▼                                         │
│   ┌──────────────────────────────────────────────────────┐       │
│   │              lib/ 封装层（隔离三方依赖）             │       │
│   │  ┌───────────┐ ┌───────────┐ ┌─────────┐ ┌────────┐  │       │
│   │  │  LLM      │ │ Supabase  │ │ Scraper │ │  PDF   │  │       │
│   │  │  Client   │ │  Client   │ │  Client │ │ Render │  │       │
│   │  └─────┬─────┘ └─────┬─────┘ └────┬────┘ └────────┘  │       │
│   └─────────┼─────────────┼────────────┼──────────────────┘       │
└─────────────┼─────────────┼────────────┼─────────────────────────┘
              ▼             ▼            ▼
       ┌──────────┐  ┌──────────────┐ ┌─────────────────┐
       │ OpenAI   │  │  Supabase    │ │ Scraper Service │
       │ API      │  │ Postgres+    │ │ (Railway)       │
       │          │  │ Auth+Storage │ │                 │
       └──────────┘  └──────────────┘ │  ┌───────────┐  │
                                      │  │ boss-cli  │  │
                                      │  │ + cron    │  │
                                      │  └─────┬─────┘  │
                                      │        ▼        │
                                      │  ┌───────────┐  │
                                      │  │ BOSS 直聘 │  │
                                      │  └───────────┘  │
                                      └─────────────────┘
```

## 二、关键设计决策

### 1. 单一 Next.js 全栈，避免微服务过早拆分
- 所有用户请求走 Server Components / Server Actions
- 不暴露独立 REST API（除非需要被 scraper 服务回调）
- 好处：类型在前后端共享、部署一键、调试简单

### 2. Scraper 独立部署
- 抓取是**长时任务 + 有状态（cookies）+ 限速**，不适合 Vercel Serverless
- 用独立 Python 服务（FastAPI + APScheduler）部署到 Railway/Fly.io
- 与 Web 通过：`Web → POST /scrape → Scraper`（按需抓取）和 `Scraper → Supabase`（写入岗位池）双向解耦

### 3. lib/ 封装层是核心
所有外部依赖（OpenAI、Supabase、Scraper、PDF 库）必须经 `lib/` 调用。业务代码只导入 `lib/` 的接口，不直接 `import OpenAI from 'openai'`。这样：
- 切换 LLM 供应商只改 `lib/llm/client.ts`
- 切换数据库只改 `lib/supabase/`
- Mock 测试只 mock `lib/`

### 4. 数据所有权清晰
- **用户私有**（profiles/projects/resumes/applications…）：启用 RLS，仅 owner 可读写
- **岗位池**（jobs）：登录用户均可读，仅 Service Role 可写
- **抓取账号**（scraper_accounts）：仅 Service Role 可读写，永远不暴露给前端

## 三、典型数据流

### A. 用户上传简历到生成

```
1. 用户上传 PDF
   → Web: actions/resume.ts:parseResume()
     → lib/pdf/extract.ts (pdf-parse 抽文本)
     → lib/llm/client.ts (gpt-4o-mini 结构化为 JSON)
     → lib/supabase/server.ts (写入 profiles + experiences + projects + project_atoms)

2. 用户进岗位市场搜索
   → Web: app/jobs/page.tsx (Server Component)
     → lib/supabase/server.ts (查询 jobs 表，带筛选)
   → 返回 SSR HTML

3. 用户点击"用 AI 生成简历"
   → Web: actions/resume.ts:generateResume(jobId)
     → lib/supabase/server.ts (取 user atoms + job 详情)
     → lib/llm/client.ts (生成 resume JSON + evidence_map)
     → 写入 resumes 表，返回 resumeId

4. 用户点 "下载 PDF"
   → Web: app/api/pdf/[resumeId]/route.ts
     → lib/pdf/render.ts (@react-pdf/renderer)
     → 返回 PDF Buffer
```

### B. 抓取服务工作流

```
1. APScheduler 触发 (每小时)
   → scraper/scheduler.py
     → 取下一个 keyword + city 任务
     → account_pool.py:next_account() 选可用账号
     → boss-cli search "<keyword>" --city <city> --json
     → parser.py 解析输出 → jobs 表 upsert
     → 更新 scraper_jobs.last_run_at

2. Web 触发按需抓取
   → Web: app/api/scrape/route.ts
     → POST scraper:8000/scrape {url}
     → scraper/app.py:scrape_url()
       → 同上流程，但只抓 1 条
     → 返回 jobId
```

## 四、目录结构

详见各子项目的 README：
- [web/README.md](web/README.md)（待创建）
- [scraper/README.md](scraper/README.md)（待创建）

## 五、可观测性

- **应用日志**：Vercel/Railway 自带 stdout 收集
- **业务埋点**：PostHog（关键事件：upload_resume, generate_resume, copy_share_link, mark_applied）
- **错误追踪**：Sentry（v2 接入，MVP 先看 Vercel logs）
- **抓取健康度**：Scraper 服务暴露 `/health`，每小时被 Web 探测一次，失败则 webhook 通知

## 六、安全

- Supabase Service Role Key 只在 Server Action / scraper 服务里使用，从不下发到客户端
- 抓取账号 cookie 加密存储于 `scraper_accounts.cookie_jsonb`，使用 Supabase 的 column-level encryption（v2）；MVP 阶段简化为环境变量注入
- 用户作品集分享链接支持密码保护 + 过期时间
- LLM 调用结果不缓存到全局，避免用户简历串号
