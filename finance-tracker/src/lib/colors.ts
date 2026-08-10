// Fixed categorical order — never cycled or reassigned per-render, so a
// category keeps the same color across every chart on the page.
export const SERIES_COLORS = [
  "var(--series-1)",
  "var(--series-2)",
  "var(--series-3)",
  "var(--series-4)",
  "var(--series-5)",
  "var(--series-6)",
  "var(--series-7)",
  "var(--series-8)",
] as const;

/**
 * Deterministic color assignment per category key (id or name). Must be a
 * pure function of the input — no module-level mutable state — since this
 * runs during server rendering, where accumulated state would drift from
 * a freshly-hydrated client and cause a hydration mismatch.
 */
export function colorForCategory(key: string): string {
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return SERIES_COLORS[hash % SERIES_COLORS.length];
}

export const STATUS_COLORS = {
  good: "var(--status-good)",
  warning: "var(--status-warning)",
  serious: "var(--status-serious)",
  critical: "var(--status-critical)",
} as const;
