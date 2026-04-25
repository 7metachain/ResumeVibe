# scraper — BOSS 直聘抓取服务

> 顶层文档见 [../README.md](../README.md) 和 [../docs/scraper-runbook.md](../docs/scraper-runbook.md)。

## 职责

- 维护一组 BOSS 账号 cookie 池（`scraper_accounts` 表）
- 周期性按 (keyword, city) 任务抓取岗位 → 写入公共 `jobs` 表
- 接受 Web 端按需 URL 抓取请求（兜底入口）
- 暴露健康检查供 Web 探测

## 目录结构

```
scraper/
├── pyproject.toml
├── config.yaml                    # 抓取关键词/城市配置
├── Dockerfile
├── src/scraper_service/
│   ├── config.py                  # 环境变量 + yaml 配置
│   ├── storage.py                 # Supabase 封装（jobs / accounts / scraper_jobs）
│   ├── boss_client.py             # boss-cli 子进程封装 + 错误归类
│   ├── account_pool.py            # 账号轮换 + 配额追踪
│   ├── parser.py                  # boss-cli JSON → jobs 行映射
│   ├── scheduler.py               # APScheduler 周期任务
│   └── app.py                     # FastAPI HTTP API
├── scripts/
│   └── seed_accounts.py           # 写入账号 cookie 到 scraper_accounts
└── tests/                         # （v2 完善）
```

## 本地运行

### 1. 安装依赖

```bash
cd scraper
uv sync
```

### 2. 配置环境

```bash
cp .env.example .env
# 填入 SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY / SCRAPER_API_KEY
```

### 3. 准备 BOSS 账号

```bash
# 在浏览器登录 zhipin.com 后
uv run boss login --cookie-source chrome

# 把 cookie 写入数据库
uv run python scripts/seed_accounts.py main ~/.config/boss-cli/credential.json
```

### 4. 启动服务

```bash
uv run uvicorn scraper_service.app:app --reload --port 8000
```

健康检查：

```bash
curl http://localhost:8000/health
```

按需抓取测试：

```bash
curl -X POST http://localhost:8000/scrape \
  -H "X-API-Key: dev-shared-secret" \
  -H "Content-Type: application/json" \
  -d '{"url":"https://www.zhipin.com/job_detail/abc123.html"}'
```

## 编码规范

### 隔离原则
- `boss_client.py` 是 **唯一** 调 boss-cli 的地方。CLI 协议变化只改这一处。
- `storage.py` 是 **唯一** 写 Supabase 的地方。表结构变化只改这一处。
- 业务逻辑（`scheduler.py`、`app.py`）不直接操作 subprocess 或 supabase-py。

### 错误处理
- 区分 4 类错误：`BossRateLimited`、`BossUnauthenticated`、`ValueError`(URL 不识别)、未知
- 触发 RateLimited → 自动 cooldown 当前账号
- 触发 Unauthenticated → 当前账号 cookie 失效，下一个调用会自动用其他账号

### 日志
- 使用标准 `logging`，INFO 级别记录每次任务结果
- 不记录 cookie 内容
- 错误用 `logger.exception(...)` 带完整堆栈

## 部署到 Railway

1. New Project → Deploy from GitHub
2. Root Directory: `scraper`
3. Variables: 见 `.env.example`
4. Health Check Path: `/health`

## 运维

详见 [../docs/scraper-runbook.md](../docs/scraper-runbook.md):
- Cookie 周更新流程
- 风控应急
- 账号轮换
