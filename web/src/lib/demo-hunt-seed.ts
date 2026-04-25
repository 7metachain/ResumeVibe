/**
 * Demo company hunt timelines — only when user has zero timelines (mock journey).
 * SEED_DEMO_HUNT=0 to disable.
 */
import { createServiceClient } from '@/lib/supabase/server';

export async function ensureDemoHuntSeededForUser(userId: string): Promise<void> {
  if (process.env.SEED_DEMO_HUNT === '0') return;

  const svc = createServiceClient();
  const { count, error } = await svc
    .from('company_hunt_timelines')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId);

  if (error) {
    const m = error.message ?? '';
    if (m.includes('company_hunt_timelines') || m.includes('schema cache') || m.includes('does not exist')) {
      return;
    }
    return;
  }
  if ((count ?? 0) > 0) return;

  const t1 = {
    user_id: userId,
    display_company: 'Demo科技',
    company_key: 'demo科技',
    notes: '演示：按公司记录的全链路时间线',
  };
  const { data: row1, error: e1 } = await svc.from('company_hunt_timelines').insert(t1).select('id').single();
  if (e1 || !row1?.id) return;

  const { data: row2, error: e2 } = await svc
    .from('company_hunt_timelines')
    .insert({
      user_id: userId,
      display_company: 'Web3 Demo Protocol',
      company_key: 'web3 demo protocol',
      notes: '演示：可一键投递来源示例公司',
    })
    .select('id')
    .single();
  if (e2 || !row2?.id) return;

  const now = new Date();
  const iso = (d: Date) => d.toISOString();

  await svc.from('company_hunt_events').insert([
    {
      timeline_id: row1.id,
      occurred_at: iso(new Date(now.getTime() - 86400000 * 5)),
      kind: 'applied',
      title: '已投递（演示）',
      body: '在投递追踪中标记；此处为公司级时间线补充说明。',
    },
    {
      timeline_id: row1.id,
      occurred_at: iso(new Date(now.getTime() - 86400000 * 3)),
      kind: 'interview',
      title: '一面 · 系统设计',
      body: '深挖过往项目与一致性设计；反馈：表达清晰，建议补充容量规划案例。',
    },
    {
      timeline_id: row1.id,
      occurred_at: iso(new Date(now.getTime() - 86400000 * 1)),
      kind: 'note',
      title: 'HR 口头反馈',
      body: '进入二面排期，等待邮件确认时间。',
    },
    {
      timeline_id: row2.id,
      occurred_at: iso(new Date(now.getTime() - 86400000 * 2)),
      kind: 'screen',
      title: '简历筛选通过（演示）',
      body: 'Web3 相关岗位可在「投递追踪」使用一键投递（演示）创建记录。',
    },
    {
      timeline_id: row2.id,
      occurred_at: iso(now),
      kind: 'other',
      title: '链上笔试邀请（演示）',
      body: '完成合约题与单元测试；限时 48h。',
    },
  ]);
}
