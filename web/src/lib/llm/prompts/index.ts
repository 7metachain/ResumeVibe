/**
 * Prompt registry.
 *
 * Each prompt module exports:
 *   - VERSION: semver-like string, bumped on meaningful changes
 *   - SCHEMA: JSON Schema for output validation
 *   - buildPrompt(): { system, user } given typed input
 *
 * Implementations land throughout Sprint 2-4. This index acts as the catalog.
 */

export const PROMPT_REGISTRY = {
  parseResume: () => import('./parseResume'),
  extractAtoms: () => import('./extractAtoms'),
  extractIntent: () => import('./extractIntent'),
  recommendJobs: () => import('./recommendJobs'),
  parseJD: () => import('./parseJD'),
  generateResume: () => import('./generateResume'),
  generateGreeting: () => import('./generateGreeting'),
  suggestRefinements: () => import('./suggestRefinements'),
} as const;

export type PromptName = keyof typeof PROMPT_REGISTRY;
