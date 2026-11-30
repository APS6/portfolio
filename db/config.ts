import { defineDb, defineTable, column } from "astro:db";

const current_status = defineTable({
  columns: {
    id: column.number({ primaryKey: true }),
    last_activity_at: column.number({ default: 0 }),
    last_coding_at: column.number({ default: 0 }),
  },
});

const stats_hour = defineTable({
  columns: {
    timestamp: column.number({ primaryKey: true }),
    keystrokes: column.number({ default: 0 }),
    keybinds: column.number({ default: 0 }),
    mouse_clicks: column.number({ default: 0 }),
    mouse_distance_mm: column.number({ default: 0 }),
    mouse_scroll_mm: column.number({ default: 0 }),
    chars_written: column.number({ default: 0 }),
    active_minutes: column.number({ default: 0 }),
    coding_minutes: column.number({ default: 0 }),
  },
});

const stats_day = defineTable({
  columns: {
    timestamp: column.number({ primaryKey: true }),
    keystrokes: column.number({ default: 0 }),
    keybinds: column.number({ default: 0 }),
    mouse_clicks: column.number({ default: 0 }),
    mouse_distance_mm: column.number({ default: 0 }),
    mouse_scroll_mm: column.number({ default: 0 }),
    chars_written: column.number({ default: 0 }),
    git_commits: column.number({ default: 0 }),
    git_lines_added: column.number({ default: 0 }),
    git_lines_removed: column.number({ default: 0 }),
    active_minutes: column.number({ default: 0 }),
    coding_minutes: column.number({ default: 0 }),
  },
});

const coding_by_language = defineTable({
  columns: {
    date: column.number(),
    language: column.text(),
    seconds: column.number({ default: 0 }),
    chars_written: column.number({ default: 0 }),
  },
  indexes: [{ on: ["date", "language"], unique: true }],
});

const ai_coding_day = defineTable({
  columns: {
    date: column.number({ primaryKey: true }),
    ai_lines_added: column.number({ default: 0 }),
    ai_lines_removed: column.number({ default: 0 }),
    ai_edits: column.number({ default: 0 }),
    human_lines_added: column.number({ default: 0 }),
    human_chars: column.number({ default: 0 }),
    ai_sessions: column.number({ default: 0 }),
    ai_seconds: column.number({ default: 0 }),
  },
});

const ai_by_model = defineTable({
  columns: {
    date: column.number(),
    model: column.text(),
    sessions: column.number({ default: 0 }),
    edits: column.number({ default: 0 }),
    lines_added: column.number({ default: 0 }),
    input_tokens: column.number({ default: 0 }),
    output_tokens: column.number({ default: 0 }),
    cached_tokens: column.number({ default: 0 }),
  },
  indexes: [{ on: ["date", "model"], unique: true }],
});

const ai_by_model_host = defineTable({
  columns: {
    date: column.number(),
    host: column.text(),
    model: column.text(),
    sessions: column.number({ default: 0 }),
    edits: column.number({ default: 0 }),
    lines_added: column.number({ default: 0 }),
    input_tokens: column.number({ default: 0 }),
    output_tokens: column.number({ default: 0 }),
    cached_tokens: column.number({ default: 0 }),
  },
  indexes: [{ on: ["date", "host", "model"], unique: true }],
});

// https://astro.build/db/config
export default defineDb({
  tables: {
    current_status,
    stats_hour,
    stats_day,
    coding_by_language,
    ai_coding_day,
    ai_by_model,
    ai_by_model_host,
  },
});
