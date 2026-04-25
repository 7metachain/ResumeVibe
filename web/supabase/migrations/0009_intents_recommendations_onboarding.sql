-- PRD 0.3：意图保存后进入「推荐岗位」一步；完成后写入时间戳。已有数据一次性视为已完成，避免老用户被重定向。

alter table public.intents
  add column if not exists recommendations_onboarding_completed_at timestamptz;

update public.intents
set recommendations_onboarding_completed_at = coalesce(
  recommendations_onboarding_completed_at,
  now()
);
