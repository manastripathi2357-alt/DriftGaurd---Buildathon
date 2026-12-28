const KEY = 'driftguard.simulated-fixes';

export type Fixes = Record<string, ReadonlySet<string>>;

/** Storage can be blocked or hold old data, so anything unexpected counts as no fixes. */
export function loadFixes(): Fixes {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    if (saved === null || typeof saved !== 'object') return {};
    return Object.fromEntries(
      Object.entries(saved)
        .filter(([, ids]) => Array.isArray(ids))
        .map(([env, ids]) => [env, new Set((ids as unknown[]).filter((id) => typeof id === 'string'))]),
    );
  } catch {
    return {};
  }
}

export function saveFixes(fixes: Fixes): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(Object.entries(fixes).map(([env, ids]) => [env, [...ids]]))));
  } catch {
    // The dashboard still works, it just forgets on refresh.
  }
}
