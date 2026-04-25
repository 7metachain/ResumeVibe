/**
 * Constants and pure types co-located with application actions.
 *
 * These can't live in `application.ts` because that file uses 'use server',
 * which restricts exports to async functions only.
 */
import type { ApplicationStatus, StatusHistoryEntry } from '@/types/database';

export const APPLICATION_STATUSES: ApplicationStatus[] = [
  'draft',
  'applied',
  'viewed',
  'chatting',
  'interview_1',
  'interview_2',
  'interview_final',
  'offer',
  'rejected',
  'ghosted',
];

export const STATUS_LABEL: Record<ApplicationStatus, string> = {
  draft: '草稿',
  applied: '已投递',
  viewed: '已查看',
  chatting: '沟通中',
  interview_1: '一面',
  interview_2: '二面',
  interview_final: '终面',
  offer: 'Offer',
  rejected: '拒绝',
  ghosted: '已读不回',
};

export interface ApplicationListItem {
  id: string;
  status: ApplicationStatus;
  applied_at: string | null;
  updated_at: string;
  resume_id: string | null;
  job_id: string | null;
  job_title: string | null;
  job_company: string | null;
  /** 用于 PRD 4.1 一键 vs 手动分组（如 Web3 演示标签） */
  job_tags: string[] | null;
  resume_headline: string | null;
}

export interface ApplicationDetail {
  id: string;
  status: ApplicationStatus;
  applied_at: string | null;
  created_at: string;
  updated_at: string;
  status_history: StatusHistoryEntry[];
  notes: string;
  resume_id: string | null;
  job_id: string | null;
  job: { id: string; title: string; company: string; source_url: string } | null;
  resume_headline: string | null;
}
