# ResumeVibe

一个帮求职者把「过往经历 + 项目作品」按不同岗位 JD 自动生成定制化简历和动态作品集网页的工具，支持从 BOSS 直聘抓取真实岗位、跳转投递、全周期追踪求职状态。

## 仓库结构

```
ai_resume/
├── web/                     # Next.js 14 App Router (主前后端)
├── scraper/                 # Python 抓取服务 (boss-cli + FastAPI)
├── docs/                    # 设计文档
│   ├── data-model.md        # Supabase 表结构
│   ├── llm-prompts.md       # LLM Prompt 设计原则
│   ├── scraper-runbook.md   # 抓取账号运维手册
│   └── deployment.md        # 部署指南
├── ARCHITECTURE.md          # 系统架构总览
├── ROADMAP.md               # Sprint 计划与里程碑
├── chat_history.md          # 历次产品讨论记录
├── idea.md                  # 原始需求
└── qa.md                    # 用户调研问题汇总
```

## 快速开始

### 前置要求

- Node.js >= 20
- Python >= 3.11
- [uv](https://github.com/astral-sh/uv)（Python 包管理）
- Supabase 项目（免费版即可）
- OpenAI API Key
- 至少 1 个 BOSS 直聘账号（用于抓取服务）

### 本地运行

```bash
# 1. Web 项目
cd web
cp .env.example .env.local        # 填入 Supabase / OpenAI 密钥
npm install
npm run db:migrate                # 应用 Supabase migration
npm run dev                       # http://localhost:3000

# 2. 抓取服务（可选，仅在需要本地调试岗位市场时启动）
cd ../scraper
cp .env.example .env
uv sync
uv run boss login                 # 用浏览器 cookie 或扫码登录
uv run uvicorn app:app --reload   # http://localhost:8000
```

详细环境配置见 [docs/deployment.md](docs/deployment.md)。

## 文档导航

| 文档 | 用途 |
|---|---|
| [ARCHITECTURE.md](ARCHITECTURE.md) | 系统架构、数据流、模块边界 |
| [ROADMAP.md](ROADMAP.md) | Sprint 计划与未来路线图 |
| [docs/data-model.md](docs/data-model.md) | Supabase 表结构、RLS 策略 |
| [docs/llm-prompts.md](docs/llm-prompts.md) | LLM Prompt 设计原则与版本管理 |
| [docs/scraper-runbook.md](docs/scraper-runbook.md) | 抓取账号 / Cookie 运维手册 |
| [docs/deployment.md](docs/deployment.md) | Vercel + Railway + Supabase 部署 |

## 当前阶段

**Phase 1 MVP** —— 跑通 7 步闭环：注册 → 素材入库 → 岗位市场 → 定制简历/作品集 → 跳转投递 → 状态追踪 → 看板。

详见 [ROADMAP.md](ROADMAP.md)。

## 设计原则

1. **事实优先**：所有 LLM 生成的简历内容必须基于用户原话或上传素材，禁止虚构数字、技术栈、动作（用 `evidence_map` 强约束）。
2. **封装隔离**：LLM、Supabase、Scraper 都通过 `lib/` 下的封装层调用，避免业务代码直接依赖三方 SDK，便于后期切换。
3. **服务端优先**：所有数据获取走 Server Components / Server Actions；客户端只承担交互。
4. **文档即合约**：表结构、Prompt、Scraper 协议变更必须先改文档，再改代码。

## License

私有项目，未授权请勿外传。
