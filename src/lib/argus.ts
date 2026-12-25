import { getSecret } from "astro:env/server";
import { z } from "zod";

const reading = z.number().nullish().catch(null);
const date = z.iso.date();
const amount = z.number().nonnegative();
const epoch = z.int().min(0).max(8e12);
const inputs = {
  timestamp: epoch,
  keystrokes: amount,
  keybinds: amount,
  mouse_clicks: amount,
  mouse_distance_mm: amount,
  mouse_scroll_mm: amount,
  chars_written: amount,
};
const history = {
  daily: z
    .array(
      z.object({
        ...inputs,
        desktop_seconds: amount.optional(),
        mobile_seconds: amount.optional(),
        zed_seconds: amount,
        ai_seconds: amount,
        ai_edits: amount,
        ai_lines_added: amount,
        ai_lines_removed: amount,
        ai_calls: amount,
        ai_input_tokens: amount,
        ai_cached_tokens: amount,
        ai_output_tokens: amount,
        git_commits: amount,
      }),
    )
    .max(365)
    .catch([]),
  hourly: z
    .array(z.object({ ...inputs, active_minutes: amount, coding_minutes: amount, mobile_seconds: amount.optional() }))
    .max(48)
    .catch([]),
  year: z
    .array(z.object({ timestamp: epoch, git_commits: amount, coding_minutes: amount, ai_seconds: amount }))
    .max(372)
    .catch([]),
  models: z
    .array(
      z.object({
        date: epoch,
        model: z.string().regex(/^[\w .+()-]{1,80}$/),
        input_tokens: amount,
        output_tokens: amount,
        cached_tokens: amount,
        cost: amount,
      }),
    )
    .catch([]),
  devices: z
    .array(
      z.object({
        date: epoch,
        host: z.enum(["nox", "domenico", "other"]),
        total_tokens: amount,
        cost: amount,
      }),
    )
    .catch([]),
  languages: z
    .array(
      z.object({
        date: epoch,
        language: z.string().regex(/^[\w .+#()-]{1,48}$/),
        seconds: amount,
        chars_written: amount,
      }),
    )
    .catch([]),
};
export type History = z.infer<z.ZodObject<typeof history>>;
const schemas = {
  presence: z.object({
    online: z.boolean(),
    coding: z.boolean(),
    studying: z.boolean(),
    mood: z.enum(["coding", "studying", "asleep", "online", "idle"]),
  }),
  server: z.object({
    host: z.literal("domenico"),
    nox: z
      .object({
        status: z.enum(["up", "down", "unknown"]),
        boot_at_ms: reading,
        cpu_temp_c: reading,
        load_1m: reading,
        ram_pct: reading,
      })
      .optional(),
    status: z.enum(["up", "down"]),
    boot_at_ms: reading,
    cpu_temp_c: reading,
    load_1m: reading,
    ram_pct: reading,
  }),
  climate: z.object({
    indoor_temp_c: reading,
    indoor_rh: reading,
    indoor_dew_point_c: reading,
    comfort_band: z.enum(["Dry", "Crisp", "Comfortable", "Muggy", "Oppressive"]).nullish().catch(null),
    outdoor_temp_c: reading,
    outdoor_rh: reading,
    outdoor_weather_code: reading,
    outdoor_aqi: reading,
  }),
  study_time: z.object({
    streak_days: reading,
    study_days_count: reading,
    hours_7d: reading,
    total_hours_all: reading,
    heatmap_16w: z
      .array(z.object({ date, hours: z.number().nonnegative() }))
      .max(112)
      .catch([]),
  }),
  health_light: z.object({ date, sleep_hours: reading, sitting_hr_bpm: reading, hrv_ms: reading }),
  computer_telemetry: z.object({
    ...history,
    date,
    active_minutes_today: reading,
    coding_minutes_today: reading,
    ai_tokens_today: reading,
    top_languages: z
      .array(
        z
          .object({
            language: z.string().regex(/^[\w+# .-]{1,30}$/),
            seconds: z.number().nonnegative(),
          })
          .nullable()
          .catch(null),
      )
      .max(8)
      .catch([]),
    circadian_24x7: z.array(z.array(z.number().nonnegative()).length(24)).length(7).catch([]),
  }),
};
export type Snapshots = { [K in keyof typeof schemas]?: z.infer<(typeof schemas)[K]> };
const keys = Object.keys(schemas);
const sql = `SELECT key, payload_json, updated_at_ms FROM public_snapshots WHERE key IN (${keys.map((k) => "'" + k + "'").join(",")}) LIMIT 6`;

let snapshotCache: { at: number; data: Snapshots } | null = null;
const CACHE_TTL_MS = 30_000;

export async function readSnapshots(): Promise<Snapshots> {
  if (snapshotCache && Date.now() - snapshotCache.at < CACHE_TTL_MS) {
    return snapshotCache.data;
  }
  const token = getSecret("ARGUS_READ_TOKEN");
  const data: Snapshots = {};
  if (!token) return data;
  try {
    const response = await fetch("https://argus-aps6.aws-ap-south-1.turso.io/v2/pipeline", {
      method: "POST",
      signal: AbortSignal.timeout(3500),
      redirect: "error",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ requests: [{ type: "execute", stmt: { sql } }, { type: "close" }] }),
    });
    if (!response.ok) throw new Error();
    const { results } = await response.json();
    for (const [key, payload, updated] of results[0].response.result.rows) {
      if (!keys.includes(key.value)) continue;
      // Only the server metrics change on nearly every ten-minute sync. Older
      // presence and study timestamps can simply mean an unchanged payload.
      if (key.value === "server" && Date.now() - Number(updated?.value) > 30 * 60_000) continue;
      try {
        const schema = schemas[key.value as keyof Snapshots];
        Object.assign(data, { [key.value]: schema.parse(JSON.parse(payload.value)) });
      } catch {
        console.warn("Invalid public snapshot", key.value);
      }
    }
    if (Object.keys(data).length) {
      snapshotCache = { at: Date.now(), data };
    }
  } catch {
    console.warn("Public snapshots unavailable");
  }
  return data;
}

export async function readHistory(): Promise<(History & { date: string }) | null> {
  const { computer_telemetry: pc } = await readSnapshots();
  if (!pc?.daily?.length) return null;
  const { daily, hourly, models, devices, languages, year, date } = pc;
  return { daily, hourly, models, devices, languages, year, date };
}
