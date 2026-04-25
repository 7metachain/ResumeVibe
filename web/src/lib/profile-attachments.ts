/**
 * Shared attachment metadata for profile / onboarding UI.
 * Must live outside `actions/*` with `'use server'` — client components cannot
 * import plain constants from server-only modules (Turbopack turns them into non-arrays).
 */

export const ATTACHMENT_KINDS = ['video', 'figma', 'portfolio', 'github', 'other'] as const;
export type AttachmentKind = (typeof ATTACHMENT_KINDS)[number];

export const ATTACHMENT_KIND_LABEL: Record<AttachmentKind, string> = {
  video: '视频',
  figma: 'Figma',
  portfolio: '作品集',
  github: 'GitHub',
  other: '其他链接',
};

export type Attachment = {
  kind: AttachmentKind;
  url: string;
  label: string;
};
