/**
 * `cn` — class names joiner. Used by all UI components.
 * Filters falsy values; doesn't merge Tailwind conflicts (KISS).
 * Upgrade to `clsx + tailwind-merge` when needed.
 */
export function cn(...args: Array<string | false | null | undefined>): string {
  return args.filter(Boolean).join(' ');
}
