import { arc, line as pathLine, curveMonotoneX } from "d3-shape";
import type { TipRow } from "./tooltip";
import { showTip, hideTip, hoverTip } from "./tooltip";
import type { History } from "./argus";

type Format = (n: number) => string;
type Series = { name: string; values: number[]; color: string };
const palette = [
  "var(--foam)",
  "var(--rose)",
  "var(--iris)",
  "var(--gold)",
  "var(--color-error)",
  "var(--green)",
  "var(--color-blue)",
  "var(--muted)",
];
const sum = (a: number[]) => a.reduce((s, n) => s + n, 0);
const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 2 });
const count: Format = (n) => compact.format(n);
const dollars: Format = (n) =>
  "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const distance: Format = (n) => (n >= 1e6 ? (n / 1e6).toFixed(2) + " km" : +(n / 1000).toFixed(2) + " m");
const duration: Format = (sec) =>
  sec > 0 && sec < 60
    ? sec + "s"
    : sec < 3600
      ? Math.floor(sec / 60) + "m"
      : Math.floor(sec / 3600) + "h " + Math.floor((sec % 3600) / 60) + "m";
const day = (ts: number) =>
  new Date(ts * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const clock = (ts: number) =>
  new Date(ts * 1000).toLocaleTimeString("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
  });
const metric = (name: string, values: number[], index: number): Series => ({
  name,
  values,
  color: palette[index % palette.length],
});
const text = (name: string) => name.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const empty = "<small>no readings in this range</small>";

function line(values: number[], peak: number) {
  return (
    pathLine<number>()
      .x((_, i) => (i * 1000) / Math.max(1, values.length - 1))
      .y((v) => 100 - (100 * v) / peak)
      .curve(curveMonotoneX)(values) ?? ""
  );
}

// Weekly totals retain the two partial calendar weeks at the range boundaries.
function weekly(dates: number[], series: Series[]) {
  const parts: number[][] = [];
  dates.forEach((date, i) => {
    if (!i || new Date(date * 1000).getUTCDay() === 1) parts.push([]);
    parts.at(-1)!.push(i);
  });
  return {
    labels: parts.map((group) => day(dates[group[0]]) + " – " + day(dates[group.at(-1)!])),
    series: series.map((s) => ({ ...s, values: parts.map((group) => sum(group.map((i) => s.values[i]))) })),
  };
}

// A focusable plot has one keyboard stop. Left/right inspect samples, up/down
// traverse weekdays on the two year views. Pointer and touch use the same cursor.
function bindCursor(
  container: HTMLElement,
  labels: string[],
  columns: number,
  describe: (i: number) => string | TipRow[],
  rows = 1,
  bars = false,
) {
  const svg = container.querySelector("svg")!;
  const cursor = svg.querySelector("rect.cursor")!;

  let current = labels.length - 1;
  function inspect(index: number, pointer?: PointerEvent) {
    current = Math.max(0, Math.min(labels.length - 1, index));
    const vb = svg.viewBox.baseVal;
    const vbW = vb.width || 1000;
    const vbH = vb.height || 100;
    const x = Math.floor(current / rows);
    const width = bars ? vbW / columns : 2;
    cursor.setAttribute("x", String(bars ? x * width : (x * vbW) / Math.max(1, columns - 1) - 1));
    cursor.setAttribute("y", String(((current % rows) * vbH) / rows));
    cursor.setAttribute("opacity", "1");
    const rect = svg.getBoundingClientRect();
    const xPos =
      pointer?.clientX ??
      rect.left + (bars ? (x + 0.5) / columns : x / Math.max(1, columns - 1)) * rect.width;
    const yPos = pointer?.clientY ?? rect.top + (((current % rows) + 0.5) * rect.height) / rows;
    const details = describe(current);
    showTip(
      svg,
      [labels[current], ...(typeof details === "string" ? details.split(" · ") : details)],
      xPos,
      yPos,
      () => {
        cursor.setAttribute("opacity", "0");
        container.querySelectorAll<HTMLElement>(".marker").forEach((dot) => (dot.hidden = true));
      },
    );
  }
  svg.onpointermove = svg.onpointerdown = (e) => {
    const box = svg.getBoundingClientRect();
    const frac = (e.clientX - box.left) / box.width;
    const x = bars ? Math.floor(frac * columns) : Math.round(frac * (columns - 1));
    const y = Math.min(rows - 1, Math.floor(((e.clientY - box.top) * rows) / box.height));
    inspect(x * rows + y, e);
  };
  svg.onblur = hideTip;
  svg.onpointerleave = (event) => {
    if (event.pointerType !== "touch") hideTip();
  };
  svg.onfocus = () => {
    if (svg.matches(":focus-visible")) inspect(current);
  };
  svg.onkeydown = (e) => {
    const step = {
      ArrowLeft: -rows,
      ArrowRight: rows,
      ArrowUp: -1,
      ArrowDown: 1,
      Home: -labels.length,
      End: labels.length,
    }[e.key];
    if (step !== undefined) {
      e.preventDefault();
      inspect(current + step);
    }
  };
}

function plot(
  parent: HTMLElement,
  title: string,
  labels: string[],
  series: Series[],
  fmt: Format = count,
  style: "line" | "stack" = "line",
  weekDates?: number[],
) {
  if (!series.length || !labels.length) return;
  const figure = document.createElement("figure");
  const stack = style === "stack";
  if (weekDates) ({ labels, series } = weekly(weekDates, series));

  const totals = labels.map((_, i) => sum(series.map((s) => s.values[i])));
  const highest = Math.max(...(stack ? totals : series.flatMap((s) => s.values)));
  const raw = Math.max(highest / 4, 1);
  const base = fmt === duration ? (raw >= 3600 ? 3600 : 60) : 10 ** Math.floor(Math.log10(raw));
  const tick =
    fmt === duration
      ? Math.ceil(raw / base) * base
      : ([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((n) => n * base >= raw) ?? 10) * base;
  const peak = tick * 4;
  const axis = (v: number) =>
    fmt === duration ? (v >= 3600 ? v / 3600 + "h" : v / 60 + "m") : (fmt === dollars ? "$" : "") + count(v);
  const scale = [0, 1, 2, 3, 4]
    .map((n) => `<span class="scale" style="top:${100 - n * 25}%">${axis(tick * n)}</span>`)
    .join("");
  const step = 1000 / labels.length;
  let art = "";
  for (const y of [0, 25, 50, 75, 100])
    art +=
      '<path d="M0 ' +
      y +
      'H1000" stroke="var(--grid)" stroke-dasharray="3 4" vector-effect="non-scaling-stroke"/>';
  if (stack) {
    labels.forEach((_, i) => {
      let y = 100;
      const nonzero = series.filter((s) => s.values[i] > 0);
      for (const s of nonzero) {
        const h = (s.values[i] / peak) * 100;
        y -= h;
        const x = (i + 0.13) * step,
          w = step * 0.74;
        const rx = Math.min(w / 2, 6),
          ry = Math.min(h, 2.4);
        art +=
          s === nonzero.at(-1)
            ? `<path fill="${s.color}" d="M${x} ${y + h}V${y + ry}q0 ${-ry} ${rx} ${-ry}h${w - 2 * rx}q${rx} 0 ${rx} ${ry}V${y + h}Z"/>`
            : `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${s.color}"/>`;
      }
    });
  } else
    for (const s of series) {
      const path = line(s.values, peak);
      art +=
        '<path d="' +
        path +
        'V100H0Z" fill="' +
        s.color +
        '" opacity="' +
        0.08 +
        '"/><path d="' +
        path +
        '" stroke="' +
        s.color +
        '" stroke-width="2.25" fill="none" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>';
    }
  const steps = Math.min(4, labels.length - 1);
  const ticks = Array.from({ length: steps + 1 }, (_, i) =>
    labels[Math.round((i * (labels.length - 1)) / Math.max(1, steps))]
      .split(" – ")[0]
      .split(/ (?=\d\d:)/)
      .at(-1),
  );
  const legend =
    series.length > 1
      ? '<div class="legend">' +
        series.map((s) => '<span style="--tone:' + s.color + '">' + text(s.name) + "</span>").join("") +
        "</div>"
      : "";
  const summary = series.length === 1 ? fmt(sum(series[0].values)) : "peak " + fmt(highest);

  figure.innerHTML = `<figcaption>${text(title)}<small>${summary}</small></figcaption>
    <div class="graph">${scale}<svg tabindex="0" role="group" aria-label="${title}, use arrow keys to inspect" class="chart" viewBox="0 0 1000 100" preserveAspectRatio="none">${art}
    <rect class="cursor" opacity="0" fill="#fff" fill-opacity="${stack ? 0.25 : 0.12}" width="${stack ? step : 2}" height="100"/></svg></div>
    <div class="ticks">${ticks.map((t) => "<span>" + t + "</span>").join("")}</div>${legend}`;
  const dots = stack
    ? []
    : series.map((s) => {
        const dot = document.createElement("i");
        dot.hidden = true;
        dot.className = "marker";
        dot.style.setProperty("--tone", s.color);
        figure.querySelector(".graph")!.append(dot);
        return dot;
      });
  const describe = (i: number): TipRow[] => {
    dots.forEach((dot, j) => {
      dot.style.left = (i * 100) / Math.max(1, labels.length - 1) + "%";
      dot.style.top = 100 - (series[j].values[i] / peak) * 100 + "%";
      dot.hidden = false;
    });
    const entries = series
      .filter((s) => !stack || s.values[i])
      .map((s) => ({ name: s.name, color: s.color, value: fmt(s.values[i]) }));
    return stack ? [...entries, "total " + fmt(totals[i])] : entries;
  };
  bindCursor(figure, labels, labels.length, describe, 1, stack);
  parent.append(figure);
}

function rank<T extends { date: number }>(
  records: T[],
  dates: number[],
  key: (r: T) => string,
  value: (r: T) => number,
) {
  const groups = new Map<string, number[]>();
  const indices = new Map(dates.map((d, i) => [d, i]));
  for (const r of records) {
    const i = indices.get(r.date);
    if (i === undefined) continue;
    const name = key(r);
    const values = groups.get(name) ?? Array(dates.length).fill(0);
    values[i] += value(r);
    groups.set(name, values);
  }
  return [...groups]
    .sort((a, b) => sum(b[1]) - sum(a[1]))
    .map(([name, values], i) => metric(name, values, i));
}
function ranking(title: string, groups: Series[], fmt: Format) {
  const total = sum(groups.map((g) => sum(g.values)));
  const rows = groups.slice(0, title === "models" ? 5 : undefined).map(({ name, color, values }) => {
    const n = sum(values);
    const pct = total ? (100 * n) / total : 0;
    return `<div class="rank" style="--tone:${color}"><span>${text(name)}</span><svg aria-hidden="true" viewBox="0 0 1000 100" preserveAspectRatio="none"><path d="${line(values, Math.max(0.001, ...values))}" stroke="${color}" vector-effect="non-scaling-stroke" stroke-width="1.3" fill="none"/></svg>
    ${fmt(n)}<small>${pct > 0 && pct < 1 ? "&lt;1" : Math.round(pct)}%</small><i style="width:${pct}%"></i></div>`;
  });
  return `<div>${title}${rows.length ? rows.join("") : "<br>" + empty}</div>`;
}

function donut(title: string, groups: Series[], fmt: Format) {
  const total = sum(groups.map((g) => sum(g.values)));
  if (!total) return `<div class="breakdown stat-panel">${title}<br>${empty}</div>`;
  let offset = 0;
  const slices = groups
    .filter((g) => sum(g.values) > 0)
    .map((g) => {
      const value = sum(g.values);
      const percent = (100 * value) / total;
      const start = offset;
      offset += percent;
      const gap = percent === 100 ? 0 : Math.min(0.95, percent * 0.24);
      const label =
        text(g.name) +
        " · " +
        (fmt === count ? value.toLocaleString("en-US") : fmt(value)) +
        " · " +
        (percent < 0.1 ? "<0.1" : percent.toFixed(1)) +
        "%";
      const segment = arc().innerRadius(69).outerRadius(90).cornerRadius(5)({
        innerRadius: 69,
        outerRadius: 90,
        startAngle: (start * Math.PI) / 50,
        endAngle: (offset * Math.PI) / 50,
        padAngle: (gap * Math.PI) / 100,
      });
      return `<path tabindex="0" role="img" aria-label="${label}" data-slice="${label}" fill="${g.color}" transform="translate(100 100)" d="${segment}"/>`;
    });
  const legend = groups
    .filter((g) => sum(g.values) > 0)
    .map(
      (g) =>
        `<span style="--tone:${g.color}" data-slice="${text(g.name)} · ${fmt(sum(g.values))} · ${((sum(g.values) * 100) / total).toFixed(1)}%">${text(g.name)}</span>`,
    )
    .join("");
  return `<div class="breakdown stat-panel">
 <svg class="donut" viewBox="0 0 200 200" role="group" aria-label="${title}">${slices.join("")}
 <text x="100" y="99" text-anchor="middle" font-size="24" fill="currentColor">${fmt === duration ? Math.round(total / 60).toLocaleString("en-US") : count(total)}</text>
 <text x="100" y="122" text-anchor="middle" font-size="14" fill="var(--muted)">${fmt === duration ? "minutes" : "characters"}</text></svg>
 <div class="legend">${legend}</div></div>`;
}

function calendar(
  parent: HTMLElement,
  title: string,
  labels: string[],
  series: Series,
  fmt: Format,
  detail?: (i: number) => string,
  scrollLeft?: number,
) {
  const figure = document.createElement("figure");
  const max = Math.max(1, ...series.values);
  const cells = series.values.map(
    (v, i) =>
      `<rect x="${Math.floor(i / 7) * 10}" y="${(i % 7) * 10}" width="8.6" height="8.6" rx="1.3" fill="${v ? series.color : "var(--color-surface)"}" opacity="${v ? 0.22 + 0.78 * Math.sqrt(v / max) : 1}"/>`,
  );
  const total = fmt(sum(series.values)) + " total";
  const summary = parent.parentElement?.querySelector(".coding-total");
  if (title === "coding" && summary) summary.textContent = total;
  const scroll = document.createElement("div");
  scroll.className = "calendar-scroll";
  scroll.innerHTML = `<svg class="chart" role="group" aria-label="${title}, use arrow keys to inspect" tabindex="0" viewBox="0 0 530 70">${cells.join("")}
      <rect class="cursor" width="8.6" height="8.6" rx="1.3" opacity="0" stroke="#fff" stroke-width="1.2" fill="none"/>
    </svg><div class="ticks">${[0, 13, 26, 39, 52].map((i) => "<span>" + labels[i * 7].split(" ").slice(1, 3).join(" ") + "</span>").join("")}</div>`;
  figure.innerHTML = title === "coding" ? "" : `<figcaption>${title}<small>${total}</small></figcaption>`;
  figure.append(scroll);
  const describe = (i: number) => fmt(series.values[i]) + (detail ? " · " + detail(i) : "");

  bindCursor(figure, labels, 53, describe, 7, true);
  parent.append(figure);
  const alignScroll = () => {
    scroll.scrollLeft = scrollLeft ?? scroll.scrollWidth;
  };
  if ("ResizeObserver" in window) {
    new ResizeObserver((_, ro) => {
      ro.disconnect();
      alignScroll();
    }).observe(scroll);
  } else {
    requestAnimationFrame(alignScroll);
  }
  return scroll;
}

class DesktopHistory extends HTMLElement {
  private data!: History & { date: string };
  private range = 90;
  private dim = "model";
  private unit = "tokens";
  private mode = "combined";
  private loaded = false;
  private area(cls: string) {
    return this.querySelector<HTMLElement>("." + cls)!;
  }

  connectedCallback() {
    const inline = this.dataset.series;
    if (inline) {
      this.removeAttribute("data-series");
      this.data = JSON.parse(inline);
      this.mount();
      return;
    }
    const src = this.dataset.src;
    if (!src) return;
    const start = () => {
      if (this.loaded) return;
      this.loaded = true;
      fetch(src)
        .then((r) => (r.ok ? r.json() : null))
        .then((json) => {
          if (!json?.daily?.length) return;
          this.data = json;
          this.mount();
        })
        .catch(() => {});
    };
    if (location.hash === "#stats" || !("IntersectionObserver" in window)) {
      start();
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          start();
        }
      },
      { rootMargin: "700px 0px" },
    );
    io.observe(this);
    if ("requestIdleCallback" in window) {
      requestIdleCallback(() => {
        io.disconnect();
        start();
      }, { timeout: 1200 });
    } else {
      setTimeout(() => {
        io.disconnect();
        start();
      }, 600);
    }
  }

  private mount() {
    const menu = this.querySelector("details")!;
    const summary = menu.querySelector("summary")!;
    menu.onkeydown = (e) => {
      if (e.key === "Escape") {
        menu.open = false;
        summary.focus();
      }
    };
    menu.addEventListener("focusout", (e) => {
      if (!menu.contains(e.relatedTarget as Node)) menu.open = false;
    });
    document.addEventListener("pointerdown", (e) => {
      if (!menu.contains(e.target as Node)) menu.open = false;
    });

    for (const button of this.querySelectorAll<HTMLButtonElement>("div[role=group] button")) {
      button.onclick = () => {
        for (const other of button.parentElement!.querySelectorAll("button"))
          other.setAttribute("aria-pressed", String(other === button));
        const { range, dim, unit, mode } = button.dataset;
        if (range) {
          this.range = Number(range);
          summary.querySelector("[data-range-label]")!.textContent = button.querySelector("span")!.textContent;
          menu.open = false;
          summary.focus({ preventScroll: true });
          this.activity();
        }
        if (dim) this.dim = dim;
        if (unit) this.unit = unit;
        if (mode) {
          this.mode = mode;
          this.annual();
        } else this.ai();
      };
    }
    this.activity();
    this.ai();
    this.annual();
  }
  private activity() {
    const { daily, hourly, languages } = this.data;
    const rows = daily.slice(-this.range);
    const dates = rows.map((r) => r.timestamp);
    const isHourly = this.range === 2;
    const readings = this.area("activity");
    const inputs = this.area("inputs");
    readings.replaceChildren();
    inputs.replaceChildren();
    const now = Math.floor(Date.now() / 3600000) * 3600;
    const hours = Array.from({ length: 48 }, (_, i) => now - (47 - i) * 3600);
    const points = isHourly ? hours.map((t) => hourly.find((h) => h.timestamp === t)) : rows;
    const labels = isHourly ? hours.map((t) => day(t + 19800) + " " + clock(t)) : dates.map(day);
    const yearOf = (t: number) => new Date(t * 1000).getUTCFullYear();
    const crossYear = yearOf(dates[0]) !== yearOf(dates.at(-1)!);
    const endpoint = (t: number) => day(t) + (crossYear ? " " + yearOf(t) : "");
    const period = endpoint(dates[0]) + " – " + endpoint(dates.at(-1)!);
    this.area("range-note").textContent = isHourly
      ? "48 hourly buckets · IST · AI & languages use the last two calendar days"
      : period + " · IST";
    this.area("period").textContent = period;
    this.area("language-period").textContent = period;
    if (!isHourly || hourly.length) {
      const lines = isHourly
        ? [
            metric(
              "desktop",
              points.map((r) => (r && "active_minutes" in r ? r.active_minutes * 60 : 0)),
              2,
            ),
            ...(points.some((r) => (r && "mobile_seconds" in r ? r.mobile_seconds ?? 0 : 0) > 0)
              ? [
                  metric(
                    "mobile",
                    points.map((r) => (r && "mobile_seconds" in r ? r.mobile_seconds ?? 0 : 0)),
                    3,
                  ),
                ]
              : []),
            metric(
              "editor",
              points.map((r) => (r && "coding_minutes" in r ? r.coding_minutes * 60 : 0)),
              1,
            ),
          ]
        : [
            ...(rows.every((r) => r.desktop_seconds != null)
              ? [
                  metric(
                    "desktop",
                    rows.map((r) => r.desktop_seconds!),
                    2,
                  ),
                ]
              : []),
            ...(rows.some((r) => (r.mobile_seconds ?? 0) > 0)
              ? [
                  metric(
                    "mobile",
                    rows.map((r) => r.mobile_seconds ?? 0),
                    3,
                  ),
                ]
              : []),
            metric(
              "editor",
              rows.map((r) => r.zed_seconds),
              1,
            ),
            metric(
              "AI",
              rows.map((r) => r.ai_seconds),
              0,
            ),
          ];

      const metrics = {
        mouse_clicks: "mouse clicks",
        mouse_distance_mm: "mouse travel",
        mouse_scroll_mm: "mouse scroll",
        chars_written: "code chars",
        keystrokes: "keystrokes",
        keybinds: "keybinds",
      };
      const totals = (Object.keys(metrics) as (keyof typeof metrics)[]).map((k) => ({
        name: metrics[k],
        format: k.endsWith("_mm") ? distance : count,
        values: points.map((r) => r?.[k] ?? 0),
      }));
      inputs.innerHTML = totals
        .map(
          ({ name, values, format }) =>
            `<figure><figcaption>${name}<small>${format(sum(values))}</small></figcaption></figure>`,
        )
        .join("");
      plot(
        readings,
        this.range === 365 ? "weekly screen time" : "screen time",
        labels,
        lines,
        duration,
        "line",
        this.range === 365 ? dates : undefined,
      );
    } else {
      inputs.innerHTML = empty;
      readings.innerHTML = empty;
    }
    const languagePanel = this.area("language-history");
    const times = rank(
      languages,
      dates,
      (r) => r.language,
      (r) => r.seconds,
    );
    const chars = rank(
      languages,
      dates,
      (r) => r.language,
      (r) => r.chars_written,
    );
    const colors = new Map(
      times.map((g, i) => {
        if (i >= palette.length) g.color = `hsl(${(i * 137.5) % 360} 42% 63%)`;
        return [g.name, g.color];
      }),
    );
    for (const g of chars) g.color = colors.get(g.name) ?? g.color;
    languagePanel.innerHTML =
      donut("time by language", times, duration) + donut("characters by language", chars, count);
    for (const slice of languagePanel.querySelectorAll<SVGElement>("[data-slice]")) {
      const [name, value, share] = slice.dataset.slice!.split(" · ");
      const color = slice.getAttribute("fill") || slice.style.getPropertyValue("--tone");
      hoverTip(slice, [name, { name: share, color, value }]);
    }
  }
  private ai() {
    const { daily, models, devices } = this.data;
    const rows = daily.slice(-this.range);
    const dates = rows.map((r) => r.timestamp);
    const labels = dates.map(day);
    const cost = this.unit === "cost";
    const fmt = cost ? dollars : count;
    const byModel = rank(
      models,
      dates,
      (r) => r.model,
      (r) => (cost ? r.cost : r.input_tokens + r.output_tokens),
    );
    const byDevice = rank(
      devices,
      dates,
      (r) => r.host,
      (r) => (cost ? r.cost : r.total_tokens),
    );
    const groups = this.dim === "model" ? byModel : byDevice;
    const series = groups.slice(0, 5);
    if (groups.length > 5)
      series.push(
        metric(
          "other",
          dates.map((_, i) => sum(groups.slice(5).map((s) => s.values[i]))),
          7,
        ),
      );
    const area = this.area("ai");
    const input = sum(rows.map((r) => r.ai_input_tokens));
    const output = sum(rows.map((r) => r.ai_output_tokens));
    const cached = sum(rows.map((r) => r.ai_cached_tokens));
    const estimate = sum(models.filter((r) => dates.includes(r.date)).map((r) => r.cost));
    const stats = [
      [
        "tokens",
        count(input + output),
        input ? Math.round((100 * cached) / input) + "% cached · " + count(output) + " out" : "—",
      ],
      ["est. API value", byModel.length ? dollars(estimate) : "—", "public list rates"],
      [
        "agent time",
        duration(sum(rows.map((r) => r.ai_seconds))),
        count(sum(rows.map((r) => r.ai_calls))) + " calls",
      ],
    ];
    area.innerHTML =
      "<dl>" +
      stats.map(([k, v, n]) => `<div><dt>${k}</dt><dd>${v}</dd><dd class="ai-note">${n}</dd></div>`).join("") +
      "</dl>";
    if (series.length)
      plot(
        area,
        (this.range === 365 ? "weekly " : "daily ") +
          (cost ? "estimated API value" : "tokens") +
          " by " +
          this.dim,
        labels,
        series,
        fmt,
        "stack",
        this.range === 365 ? dates : undefined,
      );
    else area.insertAdjacentHTML("beforeend", empty);
    const ranks = document.createElement("div");
    ranks.className = "rankings";
    ranks.innerHTML = ranking("models", byModel, fmt) + ranking("devices", byDevice, fmt);
    area.append(ranks);
  }
  private annual() {
    const area = this.area("annual");
    const prevScroll = area.querySelector<HTMLElement>(".calendar-scroll")?.scrollLeft;
    area.replaceChildren();
    if (!this.data.year.length) {
      area.innerHTML = empty;
      return;
    }
    const end = Date.parse(this.data.date) / 1000;
    const dates = Array.from({ length: 371 }, (_, i) => end - (370 - i) * 86400);
    const days = new Map(this.data.year.map((d) => [d.timestamp, d]));
    const fullDate = new Intl.DateTimeFormat("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
    const labels = dates.map((t) => fullDate.format(t * 1000));
    const commits = dates.map((t) => days.get(t)?.git_commits ?? 0);
    const editor = dates.map((t) => (days.get(t)?.coding_minutes ?? 0) * 60);
    const ai = dates.map((t) => days.get(t)?.ai_seconds ?? 0);
    const combined = editor.map((v, i) => v + ai[i]);
    if (!this.area("commits").firstChild)
      calendar(this.area("commits"), "git commits", labels, metric("commits", commits, 0), count);
    calendar(
      area,
      "coding",
      labels,
      metric("coding", this.mode === "editor" ? editor : this.mode === "AI" ? ai : combined, 1),
      duration,
      (i) => "editor " + duration(editor[i]) + " · AI " + duration(ai[i]),
      prevScroll,
    );
  }
}
customElements.define("desktop-history", DesktopHistory);
