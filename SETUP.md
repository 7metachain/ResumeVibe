# 首次启动清单

> 当前状态：Week 1 地基已完成（代码层）。
> 你需要做以下"运维"步骤后才能本地跑起来 + 进入 Sprint 2 开发。

## 必做步骤（按顺序）

### 1. Supabase 项目（10 分钟）

1. 注册 https://supabase.com，免费账号即可
2. New Project → 取个名字 → 选区域（建议 Singapore，国内访问相对快）
3. 项目就绪后到 **Settings → API**，记下 3 个值：
   - Project URL
   - `anon` `public` key  eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InluY2F0dmVmbG9ld29hYmRwYXp5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY4NTE3MDUsImV4cCI6MjA5MjQyNzcwNX0.naqgb1cyTEiwDxqytvnvUa6_mJg8f7vEi2Bh27fPbxw
   - `service_role` `secret` key
4. 到 **SQL Editor** → 把 [`web/supabase/migrations/0001_init.sql`](web/supabase/migrations/0001_init.sql) 全部复制进去 → Run
5. 到 **Authentication → URL Configuration**：
   - Site URL: `http://localhost:3000`
   - Redirect URLs 加：`http://localhost:3000/auth/callback`

### 2. OpenAI API Key（5 分钟）

1. https://platform.openai.com/api-keys → 新建 key
2. **Settings → Limits** → 设月度上限 $50（防止 prompt bug 烧光）
3. 复制 key

### 3. 配置 Web 环境

```bash
cd web
cp .env.example .env.local
```

编辑 `.env.local` 填入：
```bash
NEXT_PUBLIC_SUPABASE_URL=https://xxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_ROLE_KEY=eyJ...
OPENAI_API_KEY=sk-...
NEXT_PUBLIC_APP_URL=http://localhost:3000
SCRAPER_BASE_URL=http://localhost:8000
SCRAPER_API_KEY=dev-shared-secret
```

启动：
```bash
npm run dev
```

打开 http://localhost:3000 — 应该看到落地页。点击"免费试用" → 跳转到登录页 → 输入邮箱 → 收信 → 点链接 → 进入 dashboard。

> 走通这一步，证明 Supabase + Auth 链路 OK。

### 4. 配置 Scraper（仅在做岗位市场调试时需要）

#### 4.1 注册 BOSS 账号
- 至少 2 个手机号
- 完善基础求职者资料
- 在不同浏览器（Chrome / Edge / Brave）登录

#### 4.2 导出 cookie 并写入数据库

```bash
cd scraper
cp .env.example .env
# 填入 SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY / 同样的 SCRAPER_API_KEY

uv sync
uv tool install kabi-boss-cli            # 全局装 boss-cli

# 账号 1
uv run boss login --cookie-source chrome
uv run boss status                        # 验证可用
cp ~/.config/boss-cli/credential.json /tmp/main.json
uv run python scripts/seed_accounts.py main /tmp/main.json

# 账号 2（在另一个浏览器登好之后）
uv run boss login --cookie-source brave
cp ~/.config/boss-cli/credential.json /tmp/backup1.json
uv run python scripts/seed_accounts.py backup1 /tmp/backup1.json
```

#### 4.3 启动 scraper

```bash
uv run uvicorn scraper_service.app:app --reload --port 8000
```

验证：
```bash
curl http://localhost:8000/health
# 应返回 {"ok":true,"accounts":[...],"jobs_today":0}
```

#### 4.4 触发首次抓取

```bash
# 方式 A: 触发预设任务
curl -X POST http://localhost:8000/admin/seed -H "X-API-Key: dev-shared-secret"
# 然后等下一分钟 scheduler tick 自动跑

# 方式 B: 直接抓一个 URL 测试
curl -X POST http://localhost:8000/scrape \
  -H "X-API-Key: dev-shared-secret" \
  -H "Content-Type: application/json" \
  -d '{"url":"https://www.zhipin.com/job_detail/abc123def.html"}'
```

抓完到 Supabase Dashboard → Table Editor → jobs 表查看是否有数据。

---

## 当前阶段已经能做什么

- 看落地页 → 点击 → 注册登录（Magic Link）→ 进入受保护的 `/dashboard`
- Dashboard 显示已生成简历数 / 已投递数（目前都是 0）
- `/onboarding`、`/jobs`、`/applications` 都是占位页，标注了哪个 Sprint 实现

## 下一步（Sprint 2 开始）

按 [ROADMAP.md](ROADMAP.md) 的 Week 2 计划：
- [ ] 实现 PDF 上传 + LLM 解析 → 写入 profiles/experiences/projects
- [ ] 实现 "校对页" UI
- [ ] 实现抓取服务自动调度（已写 scheduler.py，需要部署到 Railway）

需要我继续推进 Sprint 2 时，告诉我"开始 Sprint 2"即可。

---

## 故障排查

### `npm run dev` 启动后访问报错"Invalid environment variables"
检查 `.env.local` 是否有上面 5 个必填项。

### Magic Link 邮件没收到
- 检查垃圾邮件
- Supabase 免费版每小时只有 3 封邮件配额，频繁测试会触发限流
- 可在 Supabase Dashboard → Authentication → Users 手动看用户记录

### `boss status` 显示未登录
重新跑 `uv run boss login --cookie-source chrome`，要先在浏览器里登过 zhipin.com。

### `npm run build` 在本地失败但要部署
这是 Turbopack 对中文路径的 bug，详见 [web/KNOWN_ISSUES.md](web/KNOWN_ISSUES.md)。Vercel 不受影响，可以正常部署。
