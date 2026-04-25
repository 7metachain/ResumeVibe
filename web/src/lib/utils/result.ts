/**
 * Result type for Server Actions.
 *
 * Server Actions in Next.js can throw, but for user-facing errors we prefer
 * returning a typed Result so the client can render a friendly message
 * without try/catch noise everywhere.
 */
export type Result<T, E = string> =
  | { ok: true; data: T }
  | { ok: false; error: E; code?: string };

export const ok = <T>(data: T): Result<T> => ({ ok: true, data });
export const err = <E = string>(error: E, code?: string): Result<never, E> => ({
  ok: false,
  error,
  code,
});

export function isOk<T, E>(r: Result<T, E>): r is { ok: true; data: T } {
  return r.ok;
}
