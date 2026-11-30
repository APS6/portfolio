export interface StatsTotals {
  keystrokes: number;
  keybinds: number;
  mouse_clicks: number;
  mouse_distance_mm: number;
  mouse_scroll_mm: number;
  chars_written: number;
  active_minutes: number;
  coding_minutes: number;
}

export const EMPTY_TOTALS: StatsTotals = {
  keystrokes: 0,
  keybinds: 0,
  mouse_clicks: 0,
  mouse_distance_mm: 0,
  mouse_scroll_mm: 0,
  chars_written: 0,
  active_minutes: 0,
  coding_minutes: 0,
};

export interface ActivityRow {
  keystrokes: number | null;
  keybinds: number | null;
  mouse_clicks: number | null;
  mouse_distance_mm: number | null;
  mouse_scroll_mm: number | null;
  chars_written: number | null;
  active_minutes: number | null;
  coding_minutes: number | null;
}

/** Aggregate per-interval activity rows into summary totals. */
export function sumTotals(rows: ActivityRow[]): StatsTotals {
  return rows.reduce<StatsTotals>(
    (acc, row) => ({
      keystrokes: acc.keystrokes + (row.keystrokes ?? 0),
      keybinds: acc.keybinds + (row.keybinds ?? 0),
      mouse_clicks: acc.mouse_clicks + (row.mouse_clicks ?? 0),
      mouse_distance_mm: acc.mouse_distance_mm + (row.mouse_distance_mm ?? 0),
      mouse_scroll_mm: acc.mouse_scroll_mm + (row.mouse_scroll_mm ?? 0),
      chars_written: acc.chars_written + (row.chars_written ?? 0),
      active_minutes: acc.active_minutes + (row.active_minutes ?? 0),
      coding_minutes: acc.coding_minutes + (row.coding_minutes ?? 0),
    }),
    { ...EMPTY_TOTALS },
  );
}

export type QueryResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: unknown };

/**
 * Execute a database query without throwing on connection, quota, or timeout errors.
 * Ensures SSR pages and actions degrade gracefully when Turso is unavailable.
 */
export async function safeDbQuery<T>(
  queryFn: () => Promise<T>,
  label: string,
  timeoutMs = 5000,
): Promise<QueryResult<T>> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error(`Database query "${label}" timed out after ${timeoutMs}ms`)),
        timeoutMs,
      );
    });
    const data = await Promise.race([queryFn(), timeoutPromise]);
    return { ok: true, data };
  } catch (error) {
    console.error(`[db] ${label} failed:`, error);
    return { ok: false, error };
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

const AI_MODEL_RATES: Array<{ match: RegExp; input: number; cache: number; output: number }> = [
  { match: /free|big pickle|space bunny/i, input: 0, cache: 0, output: 0 },
  { match: /gemini 4 neon/i, input: 3.0e-6, cache: 1.5e-7, output: 15.0e-6 },
  { match: /gemini 4 hydrogen/i, input: 1.5e-6, cache: 7.5e-8, output: 7.5e-6 },
  { match: /gemini 4 (argon|carbon)/i, input: 2.0e-6, cache: 1.0e-7, output: 10.0e-6 },
  { match: /gemini 3\.(8|7|6) flash/i, input: 7.5e-7, cache: 7.5e-8, output: 3.75e-6 },
  { match: /gemini 3\.5 flash/i, input: 1.5e-6, cache: 1.5e-7, output: 9.0e-6 },
  { match: /gemini 3\.1 pro/i, input: 2.0e-6, cache: 2.0e-7, output: 12.0e-6 },
  { match: /gemini 3 flash/i, input: 5.0e-7, cache: 5.0e-8, output: 3.0e-6 },
  { match: /gemini 2\.5 pro/i, input: 1.25e-6, cache: 1.25e-7, output: 10.0e-6 },
  { match: /gemini 2\.5 flash/i, input: 3.0e-7, cache: 3.0e-8, output: 2.5e-6 },
  { match: /claude opus 4\.(6|5)|claude opus 5/i, input: 5.0e-6, cache: 5.0e-7, output: 25.0e-6 },
  { match: /claude opus 4/i, input: 15.0e-6, cache: 1.5e-6, output: 75.0e-6 },
  { match: /claude sonnet/i, input: 3.0e-6, cache: 3.0e-7, output: 15.0e-6 },
  { match: /claude haiku/i, input: 1.0e-6, cache: 1.0e-7, output: 5.0e-6 },
  { match: /gpt 5/i, input: 1.75e-6, cache: 1.75e-7, output: 14.0e-6 },
  { match: /gpt oss/i, input: 1.5e-7, cache: 1.5e-8, output: 6.0e-7 },
];

export function estimateAiCostUsd(
  model: string,
  inputTokens: number,
  cachedTokens: number,
  outputTokens: number,
): number {
  const rate = AI_MODEL_RATES.find((r) => r.match.test(model || "")) ?? {
    input: 1.0e-6,
    cache: 1.0e-7,
    output: 5.0e-6,
  };
  const cached = Math.min(inputTokens || 0, cachedTokens || 0);
  const fresh = Math.max(0, (inputTokens || 0) - cached);
  return fresh * rate.input + cached * rate.cache + (outputTokens || 0) * rate.output;
}
