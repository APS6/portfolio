import { defineAction } from "astro:actions";
import { z } from "astro/zod";
import {
  db,
  stats_day,
  stats_hour,
  coding_by_language,
  ai_by_model,
  ai_by_model_host,
  ai_coding_day,
  gte,
} from "astro:db";
import { EMPTY_TOTALS, safeDbQuery, sumTotals } from "../lib/db";

type IntervalTable = typeof stats_day | typeof stats_hour;

async function fetchIntervalRange(table: IntervalTable, durationInput: string, label: string) {
  const parsedDuration = Number.parseInt(durationInput, 10);
  const durationDays = Number.isFinite(parsedDuration) && parsedDuration > 0 ? parsedDuration : 60;
  const now = Math.floor(Date.now() / 1000);
  const startTime = now - durationDays * 24 * 60 * 60;

  const [rowsRes, codingRes, aiModelsRes, aiModelHostsRes, aiDaysRes] =
    await Promise.all([
      safeDbQuery(
        () =>
          db
            .select({
              timestamp: table.timestamp,
              keystrokes: table.keystrokes,
              keybinds: table.keybinds,
              mouse_clicks: table.mouse_clicks,
              mouse_distance_mm: table.mouse_distance_mm,
              mouse_scroll_mm: table.mouse_scroll_mm,
              chars_written: table.chars_written,
              active_minutes: table.active_minutes,
              coding_minutes: table.coding_minutes,
            })
            .from(table)
            .where(gte(table.timestamp, startTime))
            .orderBy((t) => t.timestamp),
        label,
      ),
      safeDbQuery(
        () =>
          db
            .select({
              date: coding_by_language.date,
              language: coding_by_language.language,
              seconds: coding_by_language.seconds,
              chars_written: coding_by_language.chars_written,
            })
            .from(coding_by_language)
            .where(gte(coding_by_language.date, startTime))
            .orderBy((t) => t.date),
        `${label}.codingByLanguage`,
      ),
      safeDbQuery(
        () =>
          db
            .select({
              date: ai_by_model.date,
              model: ai_by_model.model,
              sessions: ai_by_model.sessions,
              edits: ai_by_model.edits,
              lines_added: ai_by_model.lines_added,
              input_tokens: ai_by_model.input_tokens,
              output_tokens: ai_by_model.output_tokens,
              cached_tokens: ai_by_model.cached_tokens,
            })
            .from(ai_by_model)
            .where(gte(ai_by_model.date, startTime))
            .orderBy((t) => t.date),
        `${label}.aiByModel`,
      ),
      safeDbQuery(
        () =>
          db
            .select({
              date: ai_by_model_host.date,
              host: ai_by_model_host.host,
              model: ai_by_model_host.model,
              sessions: ai_by_model_host.sessions,
              edits: ai_by_model_host.edits,
              lines_added: ai_by_model_host.lines_added,
              input_tokens: ai_by_model_host.input_tokens,
              output_tokens: ai_by_model_host.output_tokens,
              cached_tokens: ai_by_model_host.cached_tokens,
            })
            .from(ai_by_model_host)
            .where(gte(ai_by_model_host.date, startTime))
            .orderBy((t) => t.date),
        `${label}.aiByModelHost`,
      ),
      safeDbQuery(
        () =>
          db
            .select({
              date: ai_coding_day.date,
              ai_lines_added: ai_coding_day.ai_lines_added,
              ai_lines_removed: ai_coding_day.ai_lines_removed,
              ai_edits: ai_coding_day.ai_edits,
              ai_sessions: ai_coding_day.ai_sessions,
              ai_seconds: ai_coding_day.ai_seconds,
            })
            .from(ai_coding_day)
            .where(gte(ai_coding_day.date, startTime))
            .orderBy((t) => t.date),
        `${label}.aiCodingDay`,
      ),
    ]);

  if (!rowsRes.ok || !codingRes.ok) {
    return {
      available: false,
      totals: { ...EMPTY_TOTALS },
      rows: [],
      codingByLanguage: [],
      aiModels: [],
      aiModelHosts: [],
      aiDays: [],
    };
  }

  return {
    available: true,
    totals: sumTotals(rowsRes.data),
    rows: rowsRes.data,
    codingByLanguage: codingRes.data,
    aiModels: aiModelsRes.ok ? aiModelsRes.data : [],
    aiModelHosts: aiModelHostsRes.ok ? aiModelHostsRes.data : [],
    aiDays: aiDaysRes.ok ? aiDaysRes.data : [],
  };
}

export const server = {
  fetchDays: defineAction({
    input: z.string(),
    handler: async (input) => {
      const { available, totals, rows, codingByLanguage, aiModels, aiModelHosts, aiDays } =
        await fetchIntervalRange(stats_day, input, "actions.fetchDays");
      return { available, totals, days: rows, codingByLanguage, aiModels, aiModelHosts, aiDays };
    },
  }),
  fetchHours: defineAction({
    input: z.string(),
    handler: async (input) => {
      const { available, totals, rows, codingByLanguage, aiModels, aiModelHosts, aiDays } =
        await fetchIntervalRange(stats_hour, input, "actions.fetchHours");
      return { available, totals, hours: rows, codingByLanguage, aiModels, aiModelHosts, aiDays };
    },
  }),
};
