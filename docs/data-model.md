# 数据模型

> 单一事实源：[web/supabase/migrations/0001_init.sql](../web/supabase/migrations/0001_init.sql)
> 任何 schema 变更必须先改本文档 + 写新 migration，禁止手动改库。

## 一、表清单

| 表 | 所有权 | 说明 |
|---|---|---|
| `profiles` | 用户私有 | 基本信息（姓名、headline、联系方式） |
| `experiences` | 用户私有 | 工作 / 实习经历 |
| `projects` | 用户私有 | 项目 |
| `project_atoms` | 用户私有 | 项目 6 维度原子事实 |
| `intents` | 用户私有 | 求职意图 |
| `jobs` | 公共池 | BOSS 抓取的岗位 |
| `resumes` | 用户私有 | 生成的定制简历 |
| `portfolios` | 用户私有 (slug 公开读) | 作品集网页 |
| `applications` | 用户私有 | 投递记录 + 状态机 |
| `scraper_accounts` | 服务端私有 | 抓取账号 cookie 池 |
| `scraper_jobs` | 服务端私有 | 抓取任务调度记录 |

## 二、详细 schema

### profiles
| 字段 | 类型 | 说明 |
|---|---|---|
| `user_id` | `uuid PRIMARY KEY REFERENCES auth.users` | |
| `email` | `text` | |
| `name` | `text` | |
| `headline` | `text` | 一句话定位（可被 LLM 改写） |
| `phone` | `text` | |
| `links` | `jsonb` | 社交链接 `[{type, url}]` |
| `basics_jsonb` | `jsonb` | 教育、技能、语言等结构化数据 |
| `created_at` | `timestamptz default now()` | |
| `updated_at` | `timestamptz default now()` | |

### experiences
| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | `uuid PRIMARY KEY default gen_random_uuid()` | |
| `user_id` | `uuid REFERENCES auth.users ON DELETE CASCADE` | |
| `title` | `text NOT NULL` | 职位 |
| `company` | `text NOT NULL` | |
| `start_date` | `date` | |
| `end_date` | `date` | NULL 表示至今 |
| `bullets` | `jsonb default '[]'::jsonb` | `[{text, atom_id?}]` 每条要点可关联到一个 atom |
| `tags` | `text[] default '{}'` | |
| `display_order` | `int default 0` | |

### projects
| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | `uuid PRIMARY KEY` | |
| `user_id` | `uuid REFERENCES auth.users ON DELETE CASCADE` | |
| `title` | `text NOT NULL` | |
| `summary` | `text` | 一句话项目概述 |
| `role` | `text` | 用户在项目中的角色 |
| `tech` | `text[]` | 技术栈 |
| `links` | `jsonb` | `[{type: 'github'|'demo'|'doc', url, label}]` |
| `media` | `jsonb` | `[{type: 'image'|'video'|'embed', url, caption}]` |
| `tags` | `text[]` | |
| `display_order` | `int default 0` | |

### project_atoms
> 项目 6 维度原子事实：每个项目拆成多个原子事实，是 LLM 生成简历的"事实底层"。

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | `uuid PRIMARY KEY` | |
| `project_id` | `uuid REFERENCES projects ON DELETE CASCADE` | |
| `dimension` | `atom_dimension` | 枚举见下 |
| `raw_text` | `text NOT NULL` | 用户的原话，禁止被 LLM 改 |
| `metric` | `jsonb` | `{value, unit, baseline?}` 可选量化数据 |
| `source_confidence` | `numeric(3,2)` | 0-1，PDF 解析时的置信度，用户校对后置 1.00 |
| `created_at` | `timestamptz` | |

枚举 `atom_dimension`:
- `business` 业务背景
- `goal` 目标 / 假设
- `data_tool` 数据 / 工具
- `method` 方法 / 过程
- `collab` 协作 / 沟通
- `outcome` 成果 / 影响
- `reflection` 学习 / 反思（可选）

### intents
| 字段 | 类型 | 说明 |
|---|---|---|
| `user_id` | `uuid PRIMARY KEY` | 一对一 |
| `target_roles` | `text[]` | 想投的岗位类型 |
| `target_cities` | `text[]` | |
| `salary_min` | `int` | 月薪 K |
| `salary_max` | `int` | |
| `cross_tolerance` | `text` | 'low' | 'medium' | 'high' 跨界容忍度 |
| `exclude_companies` | `text[]` | |
| `notes` | `text` | 自由备注 |
| `updated_at` | `timestamptz` | |

### jobs（公共岗位池）
| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | `uuid PRIMARY KEY` | |
| `source` | `job_source NOT NULL` | 'boss' \| 'manual' \| ... |
| `source_id` | `text NOT NULL` | 平台原 ID（BOSS 的 securityId / encryptJobId） |
| `source_url` | `text NOT NULL` | 用于跳回投递 |
| `title` | `text NOT NULL` | |
| `company` | `text NOT NULL` | |
| `city` | `text` | |
| `district` | `text` | |
| `salary_text` | `text` | "20-30K·14薪" |
| `salary_min` | `int` | |
| `salary_max` | `int` | |
| `exp_text` | `text` | |
| `degree_text` | `text` | |
| `tags` | `text[]` | 标签 |
| `jd_text` | `text` | JD 全文 |
| `jd_parsed_jsonb` | `jsonb` | LLM parse 缓存（避免重复调用） |
| `boss_jsonb` | `jsonb` | 原始 boss-cli 输出存档 |
| `scraped_at` | `timestamptz` | 首次抓取 |
| `last_seen_at` | `timestamptz` | 最近一次确认还在 |
| `status` | `job_status default 'active'` | active \| expired \| removed |

唯一约束：`UNIQUE(source, source_id)`
索引：
- `CREATE INDEX ON jobs (city, status)`
- `CREATE INDEX ON jobs USING GIN(tags)`
- `CREATE INDEX ON jobs USING GIN(to_tsvector('simple', title || ' ' || coalesce(jd_text,'')))`

### resumes
| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | `uuid PRIMARY KEY` | |
| `user_id` | `uuid REFERENCES auth.users ON DELETE CASCADE` | |
| `job_id` | `uuid REFERENCES jobs` | NULL 表示通用版本 |
| `jd_snapshot_jsonb` | `jsonb` | 生成时的 jobs.jd_parsed_jsonb 快照，避免源岗位下架 |
| `content_jsonb` | `jsonb NOT NULL` | 简历完整结构化内容 |
| `evidence_map` | `jsonb` | `{bullet_id: atom_id}` 溯源 |
| `user_overrides` | `jsonb default '{}'::jsonb` | 用户对 AI 输出的修改，按 bullet_id 存 |
| `version` | `int default 1` | |
| `created_at` | `timestamptz` | |

### portfolios
| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | `uuid PRIMARY KEY` | |
| `user_id` | `uuid REFERENCES auth.users ON DELETE CASCADE` | |
| `resume_id` | `uuid REFERENCES resumes` | |
| `slug` | `text UNIQUE NOT NULL` | URL 短链 |
| `theme` | `text default 'minimal'` | |
| `headline` | `text` | |
| `selected_project_ids` | `uuid[]` | |
| `view_count` | `int default 0` | |
| `password_hash` | `text` | 可选密码 |
| `expires_at` | `timestamptz` | 可选过期 |
| `published_at` | `timestamptz` | |

### applications
| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | `uuid PRIMARY KEY` | |
| `user_id` | `uuid REFERENCES auth.users ON DELETE CASCADE` | |
| `resume_id` | `uuid REFERENCES resumes` | |
| `job_id` | `uuid REFERENCES jobs` | |
| `status` | `application_status default 'draft'` | 见枚举 |
| `applied_at` | `timestamptz` | 用户标记"我已投递"时设 |
| `status_history` | `jsonb default '[]'::jsonb` | `[{status, at, note}]` |
| `notes` | `text` | 用户备注 |
| `created_at` | `timestamptz` | |
| `updated_at` | `timestamptz` | |

枚举 `application_status`:
- `draft` 草稿（已生成简历未投）
- `applied` 已投递
- `viewed` 已读 / 已看简历
- `chatting` 沟通中
- `interview_1` / `interview_2` / `interview_final`
- `offer`
- `rejected`
- `ghosted` 鸽了

### scraper_accounts（仅 service role 可访问）
| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | `uuid PRIMARY KEY` | |
| `label` | `text` | 账号别名 |
| `cookie_jsonb` | `jsonb` | boss-cli credential.json 内容 |
| `last_used_at` | `timestamptz` | |
| `cookie_refreshed_at` | `timestamptz` | |
| `status` | `scraper_account_status` | active / cooldown / banned |
| `daily_quota` | `int default 200` | |
| `used_today` | `int default 0` | 每日 0 点重置 |
| `notes` | `text` | |

### scraper_jobs（任务调度）
| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | `uuid PRIMARY KEY` | |
| `keyword` | `text NOT NULL` | |
| `city` | `text NOT NULL` | |
| `last_run_at` | `timestamptz` | |
| `next_run_at` | `timestamptz` | |
| `total_scraped` | `int default 0` | |
| `enabled` | `bool default true` | |

## 三、RLS 策略

### 用户私有表（profiles, experiences, projects, project_atoms, intents, resumes, portfolios, applications）
```sql
ALTER TABLE <table> ENABLE ROW LEVEL SECURITY;

CREATE POLICY "owner_all" ON <table>
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());
```

### project_atoms 特殊（通过 project_id 关联）
```sql
CREATE POLICY "owner_via_project" ON project_atoms
  USING (EXISTS (SELECT 1 FROM projects p WHERE p.id = project_atoms.project_id AND p.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM projects p WHERE p.id = project_atoms.project_id AND p.user_id = auth.uid()));
```

### portfolios 特殊（公开读 + 私有写）
```sql
CREATE POLICY "public_read_by_slug" ON portfolios
  FOR SELECT USING (true);

CREATE POLICY "owner_write" ON portfolios
  FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE POLICY "owner_update" ON portfolios
  FOR UPDATE USING (user_id = auth.uid());
CREATE POLICY "owner_delete" ON portfolios
  FOR DELETE USING (user_id = auth.uid());
```

### jobs 公共池
```sql
ALTER TABLE jobs ENABLE ROW LEVEL SECURITY;
-- 所有登录用户可读
CREATE POLICY "authenticated_read" ON jobs FOR SELECT USING (auth.role() = 'authenticated');
-- 仅 service_role 可写（不写 policy 即可，service role 绕过 RLS）
```

### scraper_* 表
```sql
ALTER TABLE scraper_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE scraper_jobs ENABLE ROW LEVEL SECURITY;
-- 不写任何 policy → 普通用户完全无权访问
```

## 四、迁移规范

- 所有迁移文件命名：`{NNNN}_{description}.sql`
- 一旦应用到生产，禁止修改历史 migration 文件，必须新建
- 列只能增加 / 重命名 / 增加可空列；删除列或 NOT NULL 列必须分两步迁移（先废弃后删除）
- 跑迁移：`cd web && npm run db:migrate`（即 `supabase db push`）
