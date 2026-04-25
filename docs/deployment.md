# 部署指南

## 一、环境概览

| 环境 | 部署在 | 说明 |
|---|---|---|
| Web | Vercel | Next.js 主项目，自动从 main 分支部署 |
| Database / Auth / Storage | Supabase Cloud | 单一项目用于 prod 和 staging |
| Scraper | Railway 或 Fly.io | 独立 Python 服务 |
| 域名 | Cloudflare | DNS + CDN |

## 二、初次部署清单

### 2.1 Supabase
1. 新建项目 https://supabase.com/dashboard
2. 记下：`SUPABASE_URL`、`SUPABASE_ANON_KEY`、`SUPABASE_SERVICE_ROLE_KEY`
3. 跑 migration：
   ```bash
   cd web
   npx supabase link --project-ref <ref>
   npx supabase db push
   ```
4. 配置 Auth：
   - Magic Link 邮件模板（中文）
   - Site URL: `https://your-domain.com`
   - Redirect URLs: `https://your-domain.com/auth/callback`
5. Storage 创建 bucket：
   - `resume-uploads`（私有，用户上传 PDF）
   - `portfolio-media`（公开，作品集图片视频）
   - `resume-pdfs`（私有，生成的 PDF 缓存）

### 2.2 OpenAI
1. 创建 API Key
2. 设置月度限额（建议 MVP 阶段 $50/月）
3. 记下 `OPENAI_API_KEY`

### 2.3 Vercel (Web)
1. 导入 GitHub 仓库（仅 `web/` 目录）
2. 设置 Root Directory: `web`
3. 添加环境变量（见下方清单）
4. 部署

### 2.4 Railway (Scraper)
1. New Project → Deploy from GitHub
2. 设置 Root Directory: `scraper`
3. 添加环境变量（见下方清单）
4. 准备 BOSS 账号 cookie，跑 `python scripts/seed_accounts.py`
5. 部署

### 2.5 域名
- 主站：`yourapp.com` → Vercel
- API：可不开子域名，Vercel 直接服务
- Scraper：内部服务，仅 Vercel 通过 Railway 内部网络访问，不暴露公网

## 三、环境变量清单

### web/.env.local
```bash
# Supabase
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

# OpenAI
OPENAI_API_KEY=
OPENAI_MODEL_DEFAULT=gpt-4o-mini
OPENAI_MODEL_PREMIUM=gpt-4o

# Scraper Service
SCRAPER_BASE_URL=https://scraper.railway.internal:8000
SCRAPER_API_KEY=                    # 共享密钥，scraper 也配同一个

# 应用配置
NEXT_PUBLIC_APP_URL=https://yourapp.com
NEXT_PUBLIC_POSTHOG_KEY=            # 可选
```

### scraper/.env
```bash
# Supabase（用 Service Role 直接写库）
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=

# 服务自身
SCRAPER_API_KEY=                    # 与 web 相同
SCRAPER_PORT=8000

# boss-cli 行为
BOSS_REQUEST_DELAY_MIN=0.3
BOSS_REQUEST_DELAY_MAX=1.0
DAILY_QUOTA_PER_ACCOUNT=200

# 告警
ALERT_WEBHOOK_URL=                  # 可选 Discord/Slack/微信
```

## 四、CI/CD

### Web (GitHub Actions)
```yaml
# .github/workflows/web.yml（v2 添加）
- 跑 lint / typecheck / 单测
- merge 到 main → Vercel 自动部署
```

### Scraper
- merge 到 main → Railway 自动重新部署
- migration 不会自动跑（Web 端 supabase db push）

## 五、回滚

### Web
- Vercel Dashboard → Deployments → 选历史版本 → Promote to Production

### Scraper
- Railway Dashboard → Deployments → Rollback

### Database
- 不做自动回滚（数据风险）
- 必要时：`npx supabase db reset` （会清数据，仅紧急）
- 重要时间点手动备份：Supabase Dashboard → Database → Backups

## 六、监控

| 监控项 | 工具 | 阈值 |
|---|---|---|
| Web 错误率 | Vercel Analytics | > 1% 报警 |
| Scraper 健康 | Web 探测 + 邮件 | 3 次 fail |
| Supabase 连接数 | Supabase Dashboard | > 50 / 60 报警 |
| OpenAI 月费 | 自查 | 接近上限 80% 报警 |

## 七、生产运维快捷命令

```bash
# 看 Web 实时日志
vercel logs <deployment-url>

# 看 Scraper 实时日志
railway logs scraper

# 跑数据库 migration
cd web && npx supabase db push

# 紧急下架抓取数据
psql $DATABASE_URL -c "UPDATE jobs SET status='removed' WHERE source='boss';"

# 紧急停止抓取
railway service stop scraper
```
