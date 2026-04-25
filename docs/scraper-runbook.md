# 抓取服务运维手册

> 抓取是这套系统**最脆弱**的部分，cookie 7 天会过期，账号可能被风控。
> 本文档是日常维护的操作手册，请保持更新。

## 一、账号策略

### 账号准备
- **数量**：至少 3 个 BOSS 直聘账号（1 主用 + 2 备用）
- **手机号**：用不同手机号注册，避免关联封禁
- **资料完整度**：每个账号填好基础求职者资料（不填触发风控更快）
- **登录设备**：在不同浏览器或不同浏览器配置文件登录，避免设备指纹关联

### 账号轮换规则
- 每个账号每天上限 200 次请求（写在 `scraper_accounts.daily_quota`）
- 轮换器每次取 `status='active' AND used_today < daily_quota` 中 `last_used_at` 最久的
- 触发任一以下情况立即设 `status='cooldown'` + `notes` 记原因：
  - HTTP 429
  - boss-cli 返回 `code=9` 频控
  - 抓取结果连续 3 次空（说明被限流了）
- cooldown 24 小时后人工检查，可手动恢复 `active`

## 二、Cookie 维护流程（每周）

### 时间安排
每周一早上 10 点，集中刷新所有账号 cookie。

### 操作步骤

```bash
# 1. SSH 到运行 scraper 的服务器（或本地）
cd scraper

# 2. 对每个账号
for account in main backup1 backup2; do
  # 2.1. 在浏览器里登录 zhipin.com 对应账号
  # 2.2. 跑 boss-cli 提取 cookie
  uv run boss login --cookie-source chrome
  
  # 2.3. 验证可用
  uv run boss status
  
  # 2.4. 把 ~/.config/boss-cli/credential.json 内容写入数据库
  uv run python scripts/update_cookie.py --label $account --file ~/.config/boss-cli/credential.json
done

# 3. 重启 scraper 服务，让它重新加载 cookie
railway service restart scraper
# 或本地：systemctl restart scraper
```

### 验证
- 看 `/health` 返回所有账号 `cookie_valid=true`
- 跑一次手动抓取：`curl -X POST http://scraper:8000/scrape -d '{"keyword":"python","city":"杭州","limit":5}'`

## 三、风控应急响应

### 信号
- Health check 持续失败
- `jobs` 表 24 小时内没有新数据
- 多个账号同时进入 cooldown

### 排查步骤

1. **看日志**：`railway logs scraper --since 1h`
   - HTTP 429？→ 限速
   - `code=9`？→ 触发反爬
   - HTML 重定向到登录页？→ Cookie 失效
2. **降速运行**
   - 临时改 `config.yaml` 把 `interval_seconds` 从 3600 改到 7200（每 2 小时一轮）
3. **换 IP**
   - 如果 Railway 的 IP 被封，临时切到 Fly.io 部署
   - v2 考虑接入住宅 IP 代理
4. **新建账号**
   - 旧账号被封 → 注册新手机号 + 新账号
   - 旧账号留作"应急只读"

### 应急关闭抓取
紧急情况（如收到平台投诉）：
```bash
railway service stop scraper
```
Web 端依赖兜底"用户粘贴 URL 抓取"，但市场页会变空。

## 四、抓取关键词配置

`scraper/config.yaml` 中维护：

```yaml
keywords:
  - "前端开发"
  - "Java 后端"
  - "Python 后端"
  - "Golang"
  - "AI 产品经理"
  - "数据分析师"
  - "数据挖掘"
  - "数据科学家"
  - "运营"
  - "增长"
  - "市场"
  - "UI/UX 设计"
  - "产品经理"
  - "项目经理"
  - "DevOps"
  - "测试工程师"
  - "Android"
  - "iOS"
  - "区块链"
  - "机器学习"

cities:
  - "北京"
  - "上海"
  - "杭州"
  - "深圳"
  - "广州"

per_keyword_per_city_limit: 30   # 每次抓多少条
interval_seconds: 3600           # 每小时跑一轮
```

总抓取量：20 关键词 × 5 城市 × 30 条 / 小时 = 3000 条岗位/小时（含去重，实际入库约 200-500 条）。

## 五、数据合规

### 立场
- 不公开宣传"我们抓 BOSS"
- 不展示 BOSS Logo / 公司名作为来源标签（统一用"BOSS 直聘"或不标）
- 用户主动跳转才点击 BOSS 原页（不做自动跳转）
- 接到 BOSS 投诉立即下架数据并暂停抓取

### 应急下架
```sql
-- 全量下架
UPDATE jobs SET status='removed' WHERE source='boss';
-- 暂停抓取
UPDATE scraper_jobs SET enabled=false;
```

### 长期方向
规模化后（>1000 用户）应：
- 探索 BOSS 官方 API 合作
- 探索抓取协议（robots.txt 合规）
- 探索 RSS / 公开搜索接口

## 六、监控告警

### Web 端
PostHog Dashboard 监控：
- 抓取每日入库量曲线
- 用户搜索结果"零结果"率
- 按需抓取 (`/api/scrape`) 失败率

### Scraper 端
- `/health` 返回 `{accounts: [...], jobs_today: N}` 
- Web 端每小时探测一次，3 次失败发邮件给运维（你自己）

### 应急联系
- 运维负责人：（填写你自己的邮箱/微信）
- 域名 / Cloudflare：（填写）
- Railway / Vercel 账号：（填写）
