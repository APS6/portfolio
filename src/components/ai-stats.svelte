<script>
    import { estimateAiCostUsd } from "../lib/db";

    export let aiModels = [];
    export let aiModelHosts = [];
    export let aiDays = [];

    const PALETTE = [
        "#ebbcba",
        "#ea9d34",
        "#9ccfd8",
        "#c4a7e7",
        "#eb6f92",
        "#31748f",
        "#f6c177",
        "#81c8be",
    ];
    const HOST_COLORS = { nox: "#9ccfd8", domenico: "#ea9d34" };

    let unit = "tokens"; // "tokens" | "cost"
    let dim = "model"; // "model" | "device"

    function fmtNum(n) {
        if (!n) return "0";
        if (n >= 1e9) return (n / 1e9).toFixed(2) + "B";
        if (n >= 1e6) return (n / 1e6).toFixed(2) + "M";
        if (n >= 1e3) return (n / 1e3).toFixed(1) + "k";
        return String(Math.round(n));
    }

    function fmtCost(v) {
        if (!v) return "$0.00";
        if (v >= 1000) return "$" + v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        return "$" + v.toFixed(2);
    }

    function fmtTime(sec) {
        if (!sec || sec <= 0) return "0m";
        const h = Math.floor(sec / 3600);
        const m = Math.floor((sec % 3600) / 60);
        return h > 0 ? `${h}h ${m}m` : `${m}m`;
    }

    function fmtPct(part, total) {
        if (!total || !part) return "0%";
        const p = (part / total) * 100;
        return p < 1 ? "<1%" : `${Math.round(p)}%`;
    }

    function fmtShortDate(ts) {
        const d = new Date(ts * 1000);
        return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
    }

    function sparkPath(values, w = 56, h = 16) {
        if (!values || values.length === 0) return "";
        const max = Math.max(...values, 1);
        const step = values.length > 1 ? w / (values.length - 1) : w;
        return values
            .map((v, i) => `${i === 0 ? "M" : "L"}${(i * step).toFixed(1)},${(h - 2 - (v / max) * (h - 4)).toFixed(1)}`)
            .join(" ");
    }

    $: hasData = (aiModels || []).length > 0;

    $: dates = (() => {
        const set = new Set();
        for (const r of aiModels || []) set.add(r.date);
        return Array.from(set).sort((a, b) => a - b);
    })();

    function downsampleSpark(byDate) {
        const vals = dates.map((d) => byDate.get(d) || 0);
        if (vals.length <= 20) return vals;
        const step = vals.length / 20;
        const out = [];
        for (let i = 0; i < 20; i++) {
            const s = Math.floor(i * step);
            const e = Math.max(s + 1, Math.floor((i + 1) * step));
            let sum = 0;
            for (let j = s; j < e && j < vals.length; j++) sum += vals[j];
            out.push(sum);
        }
        return out;
    }

    $: summary = (() => {
        let tokens = 0, input = 0, cached = 0, output = 0, calls = 0, cost = 0;
        for (const r of aiModels || []) {
            const inp = r.input_tokens || 0;
            const cac = r.cached_tokens || 0;
            const out = r.output_tokens || 0;
            tokens += inp + out;
            input += inp;
            cached += cac;
            output += out;
            calls += r.sessions || 0;
            cost += estimateAiCostUsd(r.model, inp, cac, out);
        }
        let aiSeconds = 0, aiEdits = 0, aiLines = 0;
        for (const d of aiDays || []) {
            aiSeconds += d.ai_seconds || 0;
            aiEdits += d.ai_edits || 0;
            aiLines += d.ai_lines_added || 0;
        }
        return {
            tokens,
            cost,
            calls,
            output,
            cachePct: input > 0 ? ((cached / input) * 100).toFixed(1) : "0.0",
            aiSeconds,
            aiEdits,
            aiLines,
        };
    })();

    $: modelsRanked = (() => {
        const map = new Map();
        for (const r of aiModels || []) {
            if (!r.model || r.model === "unknown") continue;
            const tok = (r.input_tokens || 0) + (r.output_tokens || 0);
            const cost = estimateAiCostUsd(r.model, r.input_tokens || 0, r.cached_tokens || 0, r.output_tokens || 0);
            if (!map.has(r.model)) map.set(r.model, { name: r.model, tokens: 0, cost: 0, byDateTok: new Map(), byDateCost: new Map() });
            const m = map.get(r.model);
            m.tokens += tok;
            m.cost += cost;
            m.byDateTok.set(r.date, (m.byDateTok.get(r.date) || 0) + tok);
            m.byDateCost.set(r.date, (m.byDateCost.get(r.date) || 0) + cost);
        }
        return Array.from(map.values())
            .sort((a, b) => (unit === "cost" ? b.cost - a.cost : b.tokens - a.tokens))
            .slice(0, 6)
            .map((m, i) => ({
                ...m,
                color: PALETTE[i % PALETTE.length],
                spark: downsampleSpark(unit === "cost" ? m.byDateCost : m.byDateTok),
            }));
    })();

    $: devicesRanked = (() => {
        const map = new Map();
        for (const r of aiModelHosts || []) {
            const tok = (r.input_tokens || 0) + (r.output_tokens || 0);
            const cost = estimateAiCostUsd(r.model, r.input_tokens || 0, r.cached_tokens || 0, r.output_tokens || 0);
            if (!map.has(r.host)) map.set(r.host, { name: r.host, tokens: 0, cost: 0, byDateTok: new Map(), byDateCost: new Map() });
            const d = map.get(r.host);
            d.tokens += tok;
            d.cost += cost;
            d.byDateTok.set(r.date, (d.byDateTok.get(r.date) || 0) + tok);
            d.byDateCost.set(r.date, (d.byDateCost.get(r.date) || 0) + cost);
        }
        return Array.from(map.values())
            .sort((a, b) => (unit === "cost" ? b.cost - a.cost : b.tokens - a.tokens))
            .map((d, i) => ({
                ...d,
                color: HOST_COLORS[d.name] || PALETTE[i % PALETTE.length],
                spark: downsampleSpark(unit === "cost" ? d.byDateCost : d.byDateTok),
            }));
    })();

    // Stacked bar geometry (pure lightweight SVG — zero extra bundle deps!)
    $: chartSeries = dim === "device" ? devicesRanked : modelsRanked;
    $: chartBars = (() => {
        const series = chartSeries;
        const bars = dates.map((d) => {
            let total = 0;
            const segs = series.map((s) => {
                const map = unit === "cost" && s.byDateCost ? s.byDateCost : s.byDateTok;
                const val = map ? map.get(d) || 0 : 0;
                const y0 = total;
                total += val;
                return { name: s.name, color: s.color, val, y0, y1: total };
            });
            return { date: d, label: fmtShortDate(d), total, segs };
        });
        const maxTotal = Math.max(...bars.map((b) => b.total), 1);
        return { bars, maxTotal };
    })();

    let hoveredBar = null;
</script>

{#if hasData}
    <div class="bg-surface-variant text-on-surface-variant rounded border-2 border-outline mt-4 p-5 md:p-6">
        <div class="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-outline/60">
            <h3 class="text-base font-semibold text-primary">ai usage</h3>
            <div class="flex items-center gap-2 text-xs">
                <div class="inline-flex rounded border border-outline bg-surface p-0.5">
                    {#each [["model", "Model"], ["device", "Device"]] as [k, lbl]}
                        <button
                            type="button"
                            class="px-2.5 py-1 rounded transition-colors cursor-pointer {dim === k ? 'bg-surface-variant text-on-surface font-medium' : 'text-on-surface-variant/75 hover:text-on-surface'}"
                            on:click={() => (dim = k)}
                        >
                            {lbl}
                        </button>
                    {/each}
                </div>
                <div class="inline-flex rounded border border-outline bg-surface p-0.5">
                    {#each [["tokens", "Tokens"], ["cost", "Cost"]] as [k, lbl]}
                        <button
                            type="button"
                            class="px-2.5 py-1 rounded transition-colors cursor-pointer {unit === k ? 'bg-surface-variant text-on-surface font-medium' : 'text-on-surface-variant/75 hover:text-on-surface'}"
                            on:click={() => (unit = k)}
                        >
                            {lbl}
                        </button>
                    {/each}
                </div>
            </div>
        </div>

        <!-- Hero KPI Strip -->
        <div class="grid grid-cols-2 sm:grid-cols-3 gap-4 py-4 border-b border-outline/60">
            <div>
                <div class="text-xs text-on-surface-variant/75">tokens</div>
                <div class="text-2xl md:text-3xl font-bold text-on-surface tabular-nums">{fmtNum(summary.tokens)}</div>
                <div class="text-[11px] text-on-surface-variant/70">{summary.cachePct}% cached · {fmtNum(summary.output)} out</div>
            </div>
            <div>
                <div class="text-xs text-on-surface-variant/75">est. api value</div>
                <div class="text-2xl md:text-3xl font-bold text-on-surface tabular-nums">{fmtCost(summary.cost)}</div>
                <div class="text-[11px] text-on-surface-variant/70">list rates</div>
            </div>
            <div>
                <div class="text-xs text-on-surface-variant/75">calls & agent time</div>
                <div class="text-2xl md:text-3xl font-bold text-on-surface tabular-nums">{summary.calls.toLocaleString("en-US")}</div>
                <div class="text-[11px] text-on-surface-variant/70">{fmtTime(summary.aiSeconds)} · {fmtNum(summary.aiEdits)} edits</div>
            </div>
        </div>

        <!-- Stacked SVG Bar Chart -->
        {#if chartBars.bars.length > 0}
            <div class="mt-4">
                <div class="flex items-center justify-between text-[11px] text-on-surface-variant/75 mb-1.5 min-h-[18px]">
                    {#if hoveredBar}
                        <span class="font-medium text-on-surface">
                            {hoveredBar.label}: {unit === "cost" ? fmtCost(hoveredBar.total) : `${fmtNum(hoveredBar.total)} tokens`}
                        </span>
                    {:else}
                        <span>daily {unit === "cost" ? "cost" : "token"} activity</span>
                    {/if}
                    <span>peak {unit === "cost" ? fmtCost(chartBars.maxTotal) : fmtNum(chartBars.maxTotal)}</span>
                </div>
                <svg viewBox="0 0 800 165" class="w-full h-40 overflow-visible" role="img" aria-label="Daily AI token activity">
                    {#each [0.25, 0.5, 0.75, 1] as frac}
                        <line x1="0" x2="800" y1={145 - frac * 135} y2={145 - frac * 135} stroke="currentColor" stroke-opacity="0.1" stroke-dasharray="3 4" />
                    {/each}
                    {#each chartBars.bars as bar, idx}
                        {@const slotW = 800 / Math.max(chartBars.bars.length, 1)}
                        {@const barW = Math.max(2, slotW * 0.72)}
                        {@const x = idx * slotW + (slotW - barW) / 2}
                        <g
                            on:mouseenter={() => (hoveredBar = bar)}
                            on:mouseleave={() => (hoveredBar = null)}
                            class="cursor-pointer"
                        >
                            <rect x={idx * slotW} y="0" width={slotW} height="150" fill="transparent" />
                            {#each bar.segs as seg}
                                {#if seg.val > 0}
                                    {@const yTop = 145 - (seg.y1 / chartBars.maxTotal) * 135}
                                    {@const h = Math.max(1, ((seg.y1 - seg.y0) / chartBars.maxTotal) * 135)}
                                    <rect {x} y={yTop} width={barW} height={h} rx="1.5" fill={seg.color} fill-opacity={hoveredBar && hoveredBar !== bar ? 0.5 : 0.92} />
                                {/if}
                            {/each}
                            {#if idx === 0 || idx === chartBars.bars.length - 1 || idx % Math.max(1, Math.floor(chartBars.bars.length / 6)) === 0}
                                <text x={x + barW / 2} y="161" text-anchor="middle" fill="currentColor" fill-opacity="0.6" font-size="10">{bar.label}</text>
                            {/if}
                        </g>
                    {/each}
                </svg>
                <div class="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-on-surface-variant/80">
                    {#each chartSeries as s}
                        <span class="inline-flex items-center gap-1.5">
                            <span class="w-2 h-2 rounded-xs" style={`background:${s.color}`}></span>
                            <span>{s.name}</span>
                        </span>
                    {/each}
                </div>
            </div>
        {/if}

        <!-- 2-Column Breakdown: Models | Devices -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-5 mt-5 pt-4 border-t border-outline/60 text-xs">
            <div>
                <div class="font-semibold text-on-surface mb-2.5">models</div>
                <div class="space-y-2.5">
                    {#each modelsRanked as m}
                        {@const val = unit === "cost" ? m.cost : m.tokens}
                        {@const tot = unit === "cost" ? summary.cost : summary.tokens}
                        <div>
                            <div class="flex items-center justify-between gap-2">
                                <span class="flex items-center gap-1.5 min-w-0 truncate">
                                    <span class="w-2 h-2 rounded-xs shrink-0" style={`background:${m.color}`}></span>
                                    <span class="truncate text-on-surface">{m.name}</span>
                                </span>
                                <span class="flex items-center gap-2 shrink-0 tabular-nums">
                                    <svg viewBox="0 0 56 16" class="w-12 h-3.5 overflow-visible">
                                        <path d={sparkPath(m.spark)} fill="none" stroke={m.color} stroke-width="1.4" />
                                    </svg>
                                    <span class="font-medium text-on-surface">{unit === "cost" ? fmtCost(m.cost) : fmtNum(m.tokens)}</span>
                                    <span class="text-on-surface-variant/65 w-7 text-right">{fmtPct(val, tot)}</span>
                                </span>
                            </div>
                            <div class="h-0.5 bg-surface mt-1 rounded overflow-hidden">
                                <div class="h-full" style={`width:${tot > 0 ? Math.min(100, (val / tot) * 100) : 0}%;background:${m.color}`}></div>
                            </div>
                        </div>
                    {/each}
                </div>
            </div>

            <div>
                <div class="font-semibold text-on-surface mb-2.5">devices</div>
                <div class="space-y-2.5">
                    {#each devicesRanked as d}
                        {@const val = unit === "cost" ? d.cost : d.tokens}
                        {@const tot = unit === "cost" ? summary.cost : summary.tokens}
                        <div>
                            <div class="flex items-center justify-between gap-2">
                                <span class="flex items-center gap-1.5 min-w-0 truncate">
                                    <span class="w-2 h-2 rounded-xs shrink-0" style={`background:${d.color}`}></span>
                                    <span class="truncate text-on-surface">{d.name}</span>
                                </span>
                                <span class="flex items-center gap-2 shrink-0 tabular-nums">
                                    <svg viewBox="0 0 56 16" class="w-12 h-3.5 overflow-visible">
                                        <path d={sparkPath(d.spark)} fill="none" stroke={d.color} stroke-width="1.4" />
                                    </svg>
                                    <span class="font-medium text-on-surface">{unit === "cost" ? fmtCost(d.cost) : fmtNum(d.tokens)}</span>
                                    <span class="text-on-surface-variant/65 w-7 text-right">{fmtPct(val, tot)}</span>
                                </span>
                            </div>
                            <div class="h-0.5 bg-surface mt-1 rounded overflow-hidden">
                                <div class="h-full" style={`width:${tot > 0 ? Math.min(100, (val / tot) * 100) : 0}%;background:${d.color}`}></div>
                            </div>
                        </div>
                    {/each}
                </div>
            </div>
        </div>
    </div>
{/if}
