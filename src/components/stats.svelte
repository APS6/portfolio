<script>
    import {
        Area,
        Axis,
        Chart,
        Group,
        Highlight,
        Pie,
        Svg,
        Text,
        Tooltip,
    } from "layerchart";
    import { scaleUtc } from "d3-scale";
    import { utcFormat } from "d3-time-format";
    import { onMount } from "svelte";
    import { fly } from "svelte/transition";
    import { actions } from "astro:actions";
    import AiStats from "./ai-stats.svelte";

    export let available = true;
    export let totals;
    export let days;
    export let codingByLanguage;
    export let heatmapDays;
    export let heatmapCodingByLanguage;
    export let heatmapAiDays = [];
    export let aiModels = [];
    export let aiModelHosts = [];
    export let aiDays = [];
    let tickCount = 15;

    const durationOptions = [
        { value: "90", label: "3 months" },
        { value: "60", label: "2 months" },
        { value: "30", label: "30 days" },
        { value: "7", label: "7 days" },
        { value: "2", label: "48 hours" },
    ];

    let selectedDuration = durationOptions[1];
    let durationMenuOpen = false;

    const toggleDurationMenu = () => {
        durationMenuOpen = !durationMenuOpen;
    };

    const selectDuration = async (option) => {
        selectedDuration = option;
        durationMenuOpen = false;
        useHourly = Number(selectedDuration.value) < 7;
        updateTickCount();
        if (useHourly) {
            const { data, error } = await actions.fetchHours(
                selectedDuration.value,
            );
            if (error || !data || !data.available) {
                available = false;
                return;
            }
            totals = data.totals;
            hours = data.hours;
            codingByLanguage = data.codingByLanguage;
            aiModels = data.aiModels ?? aiModels;
            aiModelHosts = data.aiModelHosts ?? aiModelHosts;
            aiDays = data.aiDays ?? aiDays;
        } else {
            const { data, error } = await actions.fetchDays(
                selectedDuration.value,
            );
            if (error || !data || !data.available) {
                available = false;
                return;
            }
            totals = data.totals;
            days = data.days;
            codingByLanguage = data.codingByLanguage;
            aiModels = data.aiModels ?? aiModels;
            aiModelHosts = data.aiModelHosts ?? aiModelHosts;
            aiDays = data.aiDays ?? aiDays;
        }
    };

    const formatTickDay = utcFormat("%b %d");
    const formatTickHour = utcFormat("%H:%M");
    const formatTooltipDay = utcFormat("%a, %b %d");
    const formatTooltipHour = (value) => {
        const start = utcFormat("%a, %b %d · %H:%M")(value);
        const end = utcFormat("%H:%M")(
            new Date(value.getTime() + 60 * 60 * 1000),
        );
        return `${start} - ${end} IST`;
    };
    const IST_OFFSET_MINUTES = 330;
    const toIST = (value) =>
        new Date(value.getTime() + IST_OFFSET_MINUTES * 60 * 1000);
    const formatTick = (value) =>
        useHourly ? formatTickHour(toIST(value)) : formatTickDay(value);
    const formatTooltip = (value) =>
        useHourly ? formatTooltipHour(toIST(value)) : formatTooltipDay(value);

    const metrics = [
        "keystrokes",
        "mouse_clicks",
        "mouse_scroll_mm",
        "mouse_distance_mm",
        "chars_written",
        "keybinds",
    ];

    const metricLabels = {
        mouse_clicks: "mouse clicks",
        keystrokes: "keystrokes",
        mouse_scroll_mm: "mouse scroll",
        mouse_distance_mm: "mouse travel",
        chars_written: "code characters",
        keybinds: "keybinds",
    };

    const metricColors = {
        mouse_clicks: "#9ccfd8",
        keystrokes: "#ebbcba",
        mouse_scroll_mm: "#31748f",
        mouse_distance_mm: "#ea9d34",
        chars_written: "#f2e9e1",
        keybinds: "#eb6f92",
    };

    const numberFormat = new Intl.NumberFormat("en-US");

    const gitHeatmapColors = ["#403d52", "#9be9a8", "#40c463", "#216e39"];
    const codingHeatPalettes = {
        combined: ["#403d52", "#1e3a5f", "#2f6fed", "#6aa9ff"],
        editor: ["#403d52", "#5a2d3a", "#a85269", "#ebbcba"],
        ai: ["#403d52", "#5c411c", "#a87228", "#e6a953"],
    };

    const formatMetricValue = (metric, value) => {
        if (value == null) return "0";
        if (metric === "mouse_distance_mm" || metric === "mouse_scroll_mm") {
            return `${value.toFixed(1)} cm`;
        }
        return numberFormat.format(Math.round(value));
    };

    const formatMinutesValue = (value) => {
        if (value == null) return "0 min";
        return `${numberFormat.format(Math.round(value))} minutes`;
    };

    const formatCharsValue = (value) => {
        if (value == null) return "0";
        return numberFormat.format(Math.round(value)) + " characters";
    };

    const formatDateKey = (date) => {
        const year = date.getUTCFullYear();
        const month = String(date.getUTCMonth() + 1).padStart(2, "0");
        const day = String(date.getUTCDate()).padStart(2, "0");
        return `${year}-${month}-${day}`;
    };

    const normalizeHeatmapDate = (timestamp) => {
        const date = new Date(timestamp * 1000);
        return new Date(
            Date.UTC(
                date.getUTCFullYear(),
                date.getUTCMonth(),
                date.getUTCDate(),
            ),
        );
    };

    const normalizeTimestamp = (timestamp, stepSeconds) =>
        Math.floor(timestamp / stepSeconds) * stepSeconds;

    const buildFilledRows = (rows, stepSeconds, durationDays) => {
        const countSteps = Math.max(
            1,
            Math.round(durationDays * (stepSeconds === 3600 ? 24 : 1)),
        );

        const normalizedRows = new Map();
        for (const row of rows ?? []) {
            const ts = normalizeTimestamp(row.timestamp, stepSeconds);
            normalizedRows.set(ts, { ...row, timestamp: ts });
        }

        const nowSeconds = Math.floor(Date.now() / 1000);
        const endBase =
            normalizedRows.size > 0
                ? Math.max(...normalizedRows.keys())
                : nowSeconds;
        const end = normalizeTimestamp(endBase, stepSeconds);
        const start = end - (countSteps - 1) * stepSeconds;

        const emptyRow = {
            mouse_clicks: 0,
            keystrokes: 0,
            mouse_scroll_mm: 0,
            mouse_distance_mm: 0,
            chars_written: 0,
            keybinds: 0,
            active_minutes: 0,
            coding_minutes: 0,
        };

        const filled = [];
        for (let ts = start; ts <= end; ts += stepSeconds) {
            const row = normalizedRows.get(ts);
            filled.push(
                row ? { ...emptyRow, ...row } : { ...emptyRow, timestamp: ts },
            );
        }
        return filled;
    };

    let hours = [];
    let useHourly = false;
    let timeSeriesRows = [];
    let filledTimeSeriesRows = [];
    let seriesData = [];
    let codingRows = [];
    let heatmapDaysSource = [];
    let heatmapCodingRows = [];
    let heatmapCodingMinutesByDate = new Map();
    let timeByLanguageMap = new Map();
    let charsByLanguageMap = new Map();
    const TOP_LANGUAGES = 10;
    let timeByLanguageAll = [];
    let charsByLanguageAll = [];
    let timeByLanguage = [];
    let charsByLanguage = [];
    let timeLanguages = [];
    let charsLanguages = [];
    let allLanguages = [];
    const languagePalette = [
        "#eb6f92",
        "#f6c177",
        "#9ccfd8",
        "#31748f",
        "#c4a7e7",
        "#ebbcba",
        "#ea9d34",
        "#f2e9e1",
        "#908caa",
        "#6e6a86",
    ];
    let languageColors = new Map();
    let languageColorRange = [];
    let totalTimeMinutes = 0;
    let totalChars = 0;

    const activityMetrics = ["active_minutes", "coding_minutes"];

    const activityLabels = {
        active_minutes: "active minutes",
        coding_minutes: "coding minutes",
    };

    const activityColors = {
        active_minutes: "#c4a7e7",
        coding_minutes: "#ebbcba",
    };

    let activitySeriesData = [];
    let commitHeatmapByDate = new Map();
    let editorHeatmapByDate = new Map();
    let aiHeatmapByDate = new Map();
    let codingHeatMode = "combined"; // "combined" | "editor" | "ai"
    let codingHeatmapMax = 1;
    let commitHeatmapMax = 1;
    let yearWeeks = [];
    let yearMonthLabels = [];
    let hoveredCommitCell = null;
    let hoveredCodingCell = null;

    function getHeatColor(val, thresholds, colors) {
        if (!val || val <= 0) return colors[0];
        for (let i = thresholds.length - 1; i >= 0; i--) {
            if (val >= thresholds[i]) return colors[i + 1];
        }
        return colors[0];
    }

    function getHeatRatioColor(val, maxVal, colors) {
        if (!val || val <= 0) return colors[0];
        const ratio = val / Math.max(maxVal, 1);
        if (ratio < 0.25) return colors[1];
        if (ratio < 0.6) return colors[2];
        return colors[3];
    }

    $: timeSeriesRows = useHourly ? (hours ?? []) : (days ?? []);
    $: filledTimeSeriesRows = buildFilledRows(
        timeSeriesRows,
        useHourly ? 3600 : 86400,
        Number(selectedDuration.value),
    );

    $: seriesData = (filledTimeSeriesRows ?? []).map((row) => ({
        date: new Date(row.timestamp * 1000),
        mouse_clicks: row.mouse_clicks ?? 0,
        keystrokes: row.keystrokes ?? 0,
        mouse_scroll_mm: (row.mouse_scroll_mm ?? 0) / 10,
        mouse_distance_mm: (row.mouse_distance_mm ?? 0) / 10,
        chars_written: row.chars_written ?? 0,
        keybinds: row.keybinds ?? 0,
    }));

    $: codingRows = codingByLanguage ?? [];
    $: heatmapDaysSource = heatmapDays ?? days ?? [];
    $: heatmapCodingRows = heatmapCodingByLanguage ?? codingByLanguage ?? [];

    $: {
        heatmapCodingMinutesByDate = new Map();
        for (const row of heatmapCodingRows) {
            const minutes = (row.seconds ?? 0) / 60;
            heatmapCodingMinutesByDate.set(
                row.date,
                (heatmapCodingMinutesByDate.get(row.date) ?? 0) + minutes,
            );
        }
    }

    $: {
        timeByLanguageMap = new Map();
        charsByLanguageMap = new Map();

        for (const row of codingRows) {
            const language = row.language ?? "Unknown";
            const minutes = (row.seconds ?? 0) / 60;
            timeByLanguageMap.set(
                language,
                (timeByLanguageMap.get(language) ?? 0) + minutes,
            );
            charsByLanguageMap.set(
                language,
                (charsByLanguageMap.get(language) ?? 0) +
                    (row.chars_written ?? 0),
            );
        }
    }

    $: timeByLanguageAll = Array.from(
        timeByLanguageMap,
        ([language, value]) => ({ language, value }),
    ).sort((a, b) => b.value - a.value);

    $: charsByLanguageAll = Array.from(
        charsByLanguageMap,
        ([language, value]) => ({ language, value }),
    ).sort((a, b) => b.value - a.value);

    $: timeByLanguage = timeByLanguageAll.slice(0, TOP_LANGUAGES);
    $: charsByLanguage = charsByLanguageAll.slice(0, TOP_LANGUAGES);

    $: timeLanguages = timeByLanguage.map((row) => row.language);
    $: charsLanguages = charsByLanguage.map((row) => row.language);

    $: allLanguages = Array.from(
        new Set([
            ...timeByLanguageAll.map((row) => row.language),
            ...charsByLanguageAll.map((row) => row.language),
        ]),
    );

    $: languageColors = new Map(
        allLanguages.map((language, index) => [
            language,
            languagePalette[index % languagePalette.length],
        ]),
    );

    $: languageColorRange = allLanguages.map(
        (language) => languageColors.get(language) ?? "#6e6a86",
    );

    $: totalTimeMinutes = timeByLanguageAll.reduce(
        (acc, row) => acc + row.value,
        0,
    );
    $: totalChars = charsByLanguageAll.reduce((acc, row) => acc + row.value, 0);

    $: activitySeriesData = (filledTimeSeriesRows ?? []).map((row) => ({
        date: new Date(row.timestamp * 1000),
        active_minutes: row.active_minutes ?? 0,
        coding_minutes: row.coding_minutes ?? 0,
    }));

    $: {
        commitHeatmapByDate = new Map();
        let maxC = 1;
        for (const day of heatmapDaysSource ?? []) {
            const c = day.git_commits ?? 0;
            commitHeatmapByDate.set(
                formatDateKey(normalizeHeatmapDate(day.timestamp)),
                c,
            );
            if (c > maxC) maxC = c;
        }
        commitHeatmapMax = maxC;
    }

    $: {
        editorHeatmapByDate = new Map();
        for (const [ts, mins] of heatmapCodingMinutesByDate.entries()) {
            editorHeatmapByDate.set(
                formatDateKey(normalizeHeatmapDate(ts)),
                Math.round(mins ?? 0),
            );
        }
    }

    $: {
        aiHeatmapByDate = new Map();
        const aiSrc = (heatmapAiDays && heatmapAiDays.length > 0) ? heatmapAiDays : (aiDays ?? []);
        for (const day of aiSrc) {
            const mins = Math.round((day.ai_seconds ?? 0) / 60);
            aiHeatmapByDate.set(formatDateKey(normalizeHeatmapDate(day.date)), mins);
        }
    }

    $: activeCodingPalette = codingHeatPalettes[codingHeatMode] || codingHeatPalettes.combined;

    $: codingHeatmapMax = (() => {
        let maxM = 1;
        for (const w of yearWeeks) {
            for (const d of w.days) {
                const ed = editorHeatmapByDate.get(d.key) ?? 0;
                const ai = aiHeatmapByDate.get(d.key) ?? 0;
                const v = codingHeatMode === "editor" ? ed : codingHeatMode === "ai" ? ai : ed + ai;
                if (v > maxM) maxM = v;
            }
        }
        return maxM;
    })();

    $: {
        const lastTs =
            (heatmapDaysSource ?? []).length > 0
                ? heatmapDaysSource[heatmapDaysSource.length - 1].timestamp
                : Math.floor(Date.now() / 1000);
        const endDate = normalizeHeatmapDate(lastTs);
        const startApprox = new Date(endDate);
        startApprox.setUTCDate(startApprox.getUTCDate() - 364);
        // Align start to Sunday (UTC day 0) for a clean 52-53 week grid
        const gridStart = new Date(startApprox);
        gridStart.setUTCDate(gridStart.getUTCDate() - gridStart.getUTCDay());

        const weeks = [];
        const months = [];
        let lastMonth = -1;
        const cur = new Date(gridStart);
        let colIdx = 0;
        while (cur <= endDate) {
            const week = [];
            for (let row = 0; row < 7; row++) {
                if (cur <= endDate) {
                    const key = formatDateKey(cur);
                    const month = cur.getUTCMonth();
                    if (month !== lastMonth && (colIdx === 0 || cur.getUTCDate() <= 7)) {
                        if (colIdx > 0 || cur.getUTCDate() <= 7) {
                            months.push({
                                col: colIdx,
                                label: cur.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }),
                            });
                            lastMonth = month;
                        }
                    }
                    week.push({
                        date: new Date(cur),
                        key,
                        label: formatTooltipDay(cur),
                        row,
                    });
                }
                cur.setUTCDate(cur.getUTCDate() + 1);
            }
            weeks.push({ col: colIdx, days: week });
            colIdx++;
        }
        yearWeeks = weeks;
        yearMonthLabels = months.filter((m, idx) => idx === 0 || m.col - months[idx - 1].col >= 3);
    }

    let mq;

    const updateTickCount = () => {
        if (!mq) return;
        if (mq.matches) {
            if (selectedDuration.value < 7) {
                tickCount = 4;
            } else if (selectedDuration.value === "60") {
                tickCount = 3;
            } else {
                tickCount = 5;
            }
        } else {
            if (selectedDuration.value < 7) {
                tickCount = 12;
            } else if (selectedDuration.value < 15) {
                tickCount = selectedDuration.value;
            } else {
                tickCount = 15;
            }
        }
    };

    onMount(() => {
        mq = window.matchMedia("(max-width: 900px)");

        updateTickCount();
        mq.addEventListener("change", updateTickCount);
        return () => {
            mq.removeEventListener("change", updateTickCount);
        };
    });
</script>

<div id="stats" class="mt-16">
    <div class="flex justify-between items-center gap-4">
        <h2 class="text-primary font-semibold text-xl">stats</h2>
        {#if available}
            <div class="relative">
                <button
                    type="button"
                    class="group bg-tertiary text-on-tertiary pl-4 pr-2 py-1 rounded-full flex items-center gap-1 cursor-pointer"
                    aria-haspopup="true"
                    aria-expanded={durationMenuOpen}
                    on:click={toggleDurationMenu}
                >
                    <span class="font-medium">{selectedDuration.label}</span>
                    <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="28"
                        height="28"
                        viewBox="0 0 24 24"
                        class="transition-transform group-hover:translate-y-0.5"
                        class:rotate-180={durationMenuOpen}
                    >
                        <path
                            fill="currentColor"
                            d="m12 15l-4.243-4.242l1.415-1.414L12 12.172l2.828-2.828l1.415 1.414z"
                        />
                    </svg>
                </button>
                {#if durationMenuOpen}
                    <div
                        class="absolute right-0 z-50 mt-2 w-40 rounded-xl bg-surface text-on-surface border border-outline shadow-xl backdrop-blur-sm overflow-hidden"
                        transition:fly={{ y: -6, duration: 160 }}
                    >
                        {#each durationOptions as option}
                            <button
                                class={`w-full text-left px-4 py-2 hover:bg-surface-variant/60 transition cursor-pointer ${
                                    selectedDuration.value === option.value
                                        ? "bg-surface-variant/60"
                                        : ""
                                }`}
                                on:click={() => selectDuration(option)}
                            >
                                {option.label}
                                <span class="text-xs text-secondary"
                                    >{option.value >= 7
                                        ? "UTC"
                                        : "IST (UTC+5:30)"}</span
                                >
                            </button>
                        {/each}
                    </div>
                {/if}
            </div>
        {:else}
            <span
                class="inline-flex items-center gap-2 rounded-full bg-surface-variant border border-outline px-3.5 py-1 text-xs text-on-surface-variant"
            >
                <span class="h-1.5 w-1.5 rounded-full bg-error"></span>
                <span>offline</span>
            </span>
        {/if}
    </div>
    {#if available}
    <div class="flex flex-wrap gap-2 mt-4">
        <div
            class="flex flex-col items-center flex-1 px-2 py-1.5 bg-surface-variant border-2 border-tertiary text-secondary rounded-md"
        >
            <h3 class="text-center">mouse clicks</h3>
            <span class="text-2xl"
                >{(totals.mouse_clicks / 1000).toFixed(1)}k</span
            >
        </div>
        <div
            class="flex flex-col items-center flex-1 px-2 py-1.5 bg-surface-variant border-2 border-tertiary text-secondary rounded-md"
        >
            <h3 class="text-center">mouse travel</h3>
            <span class="text-2xl"
                >{(totals.mouse_distance_mm / 1000).toFixed(1)}<span
                    class="text-sm">m</span
                ></span
            >
        </div>
        <div
            class="flex flex-col items-center flex-1 px-2 py-1.5 bg-surface-variant border-2 border-tertiary text-secondary rounded-md"
        >
            <h3 class="text-center">mouse scroll</h3>
            <span class="text-2xl"
                >{(totals.mouse_scroll_mm / 1000).toFixed(1)}<span
                    class="text-sm">m</span
                ></span
            >
        </div>
        <div
            class="flex flex-col items-center flex-1 px-2 py-1.5 bg-surface-variant border-2 border-tertiary text-secondary rounded-md"
        >
            <h3 class="text-center">code chars</h3>
            <span class="text-2xl"
                >{(totals.chars_written / 1000).toFixed(1)}k</span
            >
        </div>
        <div
            class="flex flex-col items-center flex-1 px-2 py-1.5 bg-surface-variant border-2 border-tertiary text-secondary rounded-md"
        >
            <h3 class="text-center">keystrokes</h3>
            <span class="text-2xl"
                >{(totals.keystrokes / 1000).toFixed(1)}k</span
            >
        </div>
        <div
            class="flex flex-col items-center flex-1 px-2 py-1.5 bg-surface-variant border-2 border-tertiary text-secondary rounded-md"
        >
            <h3 class="text-center">keybinds</h3>
            <span class="text-2xl">{(totals.keybinds / 1000).toFixed(1)}k</span>
        </div>
    </div>
    <div
        class="bg-surface-variant text-on-surface-variant rounded border-2 border-outline mt-4 px-8 py-4"
    >
        <div class="h-75 chart-touch-scroll">
            <Chart
                data={seriesData}
                x="date"
                xScale={scaleUtc()}
                y={metrics}
                yDomain={[0, null]}
                padding={{ left: 32, bottom: 24, right: 0 }}
                tooltip={{ mode: "bisect-x" }}
            >
                <Svg>
                    <Axis
                        placement="left"
                        rule
                        tickLength={5}
                        tickLabelProps={{ dx: -10 }}
                        classes={{
                            rule: "stroke-on-surface-variant/40 ",
                            tick: "stroke-on-surface-variant/40 ",
                            tickLabel: "fill-on-surface-variant text-xs mr-1",
                        }}
                    />
                    <Axis
                        placement="bottom"
                        format={formatTick}
                        tickLength={6}
                        ticks={tickCount}
                        tickLabelProps={{
                            dy: 8,
                        }}
                        rule
                        classes={{
                            rule: "stroke-on-surface-variant/40 ",
                            tick: "stroke-on-surface-variant/40 ",
                            tickLabel: "fill-on-surface-variant text-xs",
                        }}
                    />

                    {#each metrics as metric}
                        <Area
                            y1={(d) => d[metric]}
                            fill={metricColors[metric]}
                            fillOpacity={0.15}
                            line={{
                                stroke: metricColors[metric],
                                class: "stroke-2",
                            }}
                        />
                        <Highlight
                            y={(d) => d[metric]}
                            points={{ fill: metricColors[metric] }}
                        />
                    {/each}
                    <Highlight lines />
                </Svg>

                <Tooltip.Root
                    classes={{
                        container:
                            "bg-surface text-on-surface border-secondary border rounded-lg p-4 text-xs",
                        content: "",
                    }}
                    let:data
                >
                    <Tooltip.Header>{formatTooltip(data.date)}</Tooltip.Header>
                    <Tooltip.List>
                        {#each metrics as metric}
                            <Tooltip.Item
                                label={metricLabels[metric]}
                                value={formatMetricValue(metric, data[metric])}
                                color={metricColors[metric]}
                            />
                        {/each}
                    </Tooltip.List>
                </Tooltip.Root>
            </Chart>
        </div>
        <div
            class="mt-3 flex flex-wrap justify-center gap-3 text-xs text-secondary"
        >
            {#each metrics as metric}
                <div class="flex items-center gap-2">
                    <span
                        class="h-2.5 w-2.5 rounded-full"
                        style={`background-color: ${metricColors[metric]};`}
                    ></span>
                    <span>{metricLabels[metric]}</span>
                </div>
            {/each}
        </div>
    </div>

    <div
        class="bg-surface-variant text-on-surface-variant rounded border-2 border-outline mt-4 px-8 py-4"
    >
        <div class="h-75 chart-touch-scroll">
            <Chart
                data={activitySeriesData}
                x="date"
                xScale={scaleUtc()}
                y={activityMetrics}
                yDomain={[0, null]}
                padding={{ left: 32, bottom: 24, right: 0 }}
                tooltip={{ mode: "bisect-x" }}
            >
                <Svg>
                    <Axis
                        placement="left"
                        rule
                        tickLength={5}
                        tickLabelProps={{ dx: -10 }}
                        classes={{
                            rule: "stroke-on-surface-variant/40 ",
                            tick: "stroke-on-surface-variant/40 ",
                            tickLabel: "fill-on-surface-variant text-xs mr-1",
                        }}
                    />
                    <Axis
                        placement="bottom"
                        format={formatTick}
                        tickLength={6}
                        ticks={tickCount}
                        tickLabelProps={{
                            dy: 8,
                        }}
                        rule
                        classes={{
                            rule: "stroke-on-surface-variant/40 ",
                            tick: "stroke-on-surface-variant/40 ",
                            tickLabel: "fill-on-surface-variant text-xs",
                        }}
                    />

                    {#each activityMetrics as metric}
                        <Area
                            y1={(d) => d[metric]}
                            fill={activityColors[metric]}
                            fillOpacity={0.15}
                            line={{
                                stroke: activityColors[metric],
                                class: "stroke-2",
                            }}
                        />
                        <Highlight
                            y={(d) => d[metric]}
                            points={{ fill: activityColors[metric] }}
                        />
                    {/each}
                    <Highlight lines />
                </Svg>

                <Tooltip.Root
                    classes={{
                        container:
                            "bg-surface text-on-surface border-secondary border rounded-lg p-4 text-xs",
                        content: "",
                    }}
                    let:data
                >
                    <Tooltip.Header>{formatTooltip(data.date)}</Tooltip.Header>
                    <Tooltip.List>
                        {#each activityMetrics as metric}
                            <Tooltip.Item
                                label={activityLabels[metric]}
                                value={formatMinutesValue(data[metric])}
                                color={activityColors[metric]}
                            />
                        {/each}
                    </Tooltip.List>
                </Tooltip.Root>
            </Chart>
        </div>
        <div
            class="mt-2 flex flex-wrap justify-center gap-3 text-xs text-secondary"
        >
            {#each activityMetrics as metric}
                <div class="flex items-center gap-2">
                    <span
                        class="h-2.5 w-2.5 rounded-full"
                        style={`background-color: ${activityColors[metric]};`}
                    ></span>
                    <span>{activityLabels[metric]}</span>
                </div>
            {/each}
        </div>
    </div>

    <AiStats {aiModels} {aiModelHosts} {aiDays} />

    <div class="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
        <div
            class="bg-surface-variant text-on-surface-variant rounded border-2 border-outline p-6"
        >
            <div class="h-65 chart-touch-scroll">
                <Chart
                    data={timeByLanguageAll}
                    x="value"
                    c="language"
                    cDomain={allLanguages}
                    cRange={languageColorRange}
                    tooltip={{ mode: "manual" }}
                    let:tooltip
                >
                    <Svg>
                        <Group center>
                            <Pie
                                innerRadius={-20}
                                cornerRadius={5}
                                padAngle={0.02}
                                {tooltip}
                            />
                            <Text
                                value={numberFormat.format(
                                    Math.round(totalTimeMinutes),
                                )}
                                textAnchor="middle"
                                verticalAnchor="middle"
                                class="text-3xl fill-on-surface-variant select-none"
                                dy={2}
                            />
                            <Text
                                value="minutes"
                                textAnchor="middle"
                                verticalAnchor="middle"
                                class="text-xs fill-on-surface-variant/70 select-none"
                                dy={20}
                            />
                        </Group>
                    </Svg>

                    <Tooltip.Root
                        classes={{
                            container:
                                "bg-surface text-on-surface border-secondary border rounded-lg p-4 text-xs",
                            content: "",
                        }}
                        let:data
                    >
                        <Tooltip.Header>{data.language}</Tooltip.Header>
                        <Tooltip.List>
                            <Tooltip.Item
                                value={formatMinutesValue(data.value)}
                                color={languageColors.get(data.language)}
                            />
                        </Tooltip.List>
                    </Tooltip.Root>
                </Chart>
            </div>
            <div class="mt-3 flex flex-wrap gap-3 text-xs text-secondary">
                {#each timeLanguages as language}
                    <div class="flex items-center gap-2">
                        <span
                            class="h-2.5 w-2.5 rounded-full"
                            style={`background-color: ${languageColors.get(language)};`}
                        ></span>
                        <span>{language}</span>
                    </div>
                {/each}
            </div>
        </div>

        <div
            class="bg-surface-variant text-on-surface-variant rounded border-2 border-outline p-6"
        >
            <div class="h-65 chart-touch-scroll">
                <Chart
                    data={charsByLanguageAll}
                    x="value"
                    c="language"
                    cDomain={allLanguages}
                    cRange={languageColorRange}
                    tooltip={{ mode: "manual" }}
                    let:tooltip
                >
                    <Svg>
                        <Group center>
                            <Pie
                                innerRadius={-20}
                                cornerRadius={5}
                                padAngle={0.02}
                                {tooltip}
                            />
                            <Text
                                value={numberFormat.format(
                                    Math.round(totalChars),
                                )}
                                textAnchor="middle"
                                verticalAnchor="middle"
                                class="text-3xl fill-on-surface-variant select-none"
                                dy={2}
                            />
                            <Text
                                value="characters"
                                textAnchor="middle"
                                verticalAnchor="middle"
                                class="text-xs fill-on-surface-variant/70 select-none"
                                dy={20}
                            />
                        </Group>
                    </Svg>

                    <Tooltip.Root
                        classes={{
                            container:
                                "bg-surface text-on-surface border-secondary border rounded-lg p-4 text-xs",
                            content: "",
                        }}
                        let:data
                    >
                        <Tooltip.Header>{data.language}</Tooltip.Header>
                        <Tooltip.List>
                            <Tooltip.Item
                                value={formatCharsValue(data.value)}
                                color={languageColors.get(data.language)}
                            />
                        </Tooltip.List>
                    </Tooltip.Root>
                </Chart>
            </div>
            <div class="mt-3 flex flex-wrap gap-3 text-xs text-secondary">
                {#each charsLanguages as language}
                    <div class="flex items-center gap-2">
                        <span
                            class="h-2.5 w-2.5 rounded-full"
                            style={`background-color: ${languageColors.get(language)};`}
                        ></span>
                        <span>{language}</span>
                    </div>
                {/each}
            </div>
        </div>
    </div>

    <div class="grid grid-cols-1 gap-4 mt-4">
        <div
            class="bg-surface-variant text-on-surface-variant rounded border-2 border-outline p-5 md:p-6"
        >
            <div class="flex items-center justify-between gap-2 mb-3 min-h-[20px]">
                <h3 class="text-sm text-secondary">git commits · past year</h3>
                {#if hoveredCommitCell}
                    <span class="text-xs text-on-surface tabular-nums">
                        {hoveredCommitCell.label}: <strong>{hoveredCommitCell.value}</strong> commits
                    </span>
                {/if}
            </div>
            <div class="p-3 border border-outline rounded overflow-x-auto">
                <svg
                    viewBox={`0 0 ${Math.max(1, yearWeeks.length) * 15 + 4} 122`}
                    class="w-full min-w-[660px] h-auto overflow-visible"
                    role="img"
                    aria-label="Full year git commits heatmap"
                >
                    {#each yearMonthLabels as m}
                        <text
                            x={m.col * 15}
                            y="10"
                            fill="currentColor"
                            fill-opacity="0.7"
                            font-size="10"
                        >{m.label}</text>
                    {/each}
                    {#each yearWeeks as w}
                        {#each w.days as d}
                            {@const val = Math.round(commitHeatmapByDate.get(d.key) ?? 0)}
                            <rect
                                x={w.col * 15}
                                y={18 + d.row * 15}
                                width="12"
                                height="12"
                                rx="3"
                                fill={getHeatColor(val, [1, 3, 6], gitHeatmapColors)}
                                class="cursor-pointer transition-opacity hover:opacity-80"
                                on:mouseenter={() => (hoveredCommitCell = { label: d.label, value: val })}
                                on:mouseleave={() => (hoveredCommitCell = null)}
                            />
                        {/each}
                    {/each}
                </svg>
            </div>
        </div>

        <div
            class="bg-surface-variant text-on-surface-variant rounded border-2 border-outline p-5 md:p-6"
        >
            <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div class="flex items-center gap-3 min-h-[20px]">
                    <h3 class="text-sm text-secondary">coding activity · past year</h3>
                    {#if hoveredCodingCell}
                        <span class="text-xs text-on-surface tabular-nums">
                            {hoveredCodingCell.label}: <strong>{formatMinutesValue(hoveredCodingCell.value)}</strong>
                            {#if codingHeatMode === "combined"}
                                <span class="text-on-surface-variant/75">({hoveredCodingCell.ai}m AI · {hoveredCodingCell.editor}m Editor)</span>
                            {/if}
                        </span>
                    {/if}
                </div>
                <div class="inline-flex rounded border border-outline bg-surface p-0.5 text-xs">
                    {#each [["combined", "Combined"], ["editor", "Editor"], ["ai", "AI"]] as [k, lbl]}
                        <button
                            type="button"
                            class="px-2.5 py-0.5 rounded transition-colors cursor-pointer {codingHeatMode === k ? 'bg-surface-variant text-on-surface font-medium' : 'text-on-surface-variant/75 hover:text-on-surface'}"
                            on:click={() => (codingHeatMode = k)}
                        >
                            {lbl}
                        </button>
                    {/each}
                </div>
            </div>
            <div class="p-3 border border-outline rounded overflow-x-auto">
                <svg
                    viewBox={`0 0 ${Math.max(1, yearWeeks.length) * 15 + 4} 122`}
                    class="w-full min-w-[660px] h-auto overflow-visible"
                    role="img"
                    aria-label="Full year coding activity heatmap"
                >
                    {#each yearMonthLabels as m}
                        <text
                            x={m.col * 15}
                            y="10"
                            fill="currentColor"
                            fill-opacity="0.7"
                            font-size="10"
                        >{m.label}</text>
                    {/each}
                    {#each yearWeeks as w}
                        {#each w.days as d}
                            {@const ed = editorHeatmapByDate.get(d.key) ?? 0}
                            {@const ai = aiHeatmapByDate.get(d.key) ?? 0}
                            {@const val = codingHeatMode === "editor" ? ed : codingHeatMode === "ai" ? ai : ed + ai}
                            <rect
                                x={w.col * 15}
                                y={18 + d.row * 15}
                                width="12"
                                height="12"
                                rx="3"
                                fill={getHeatRatioColor(val, codingHeatmapMax, activeCodingPalette)}
                                class="cursor-pointer transition-opacity hover:opacity-80"
                                on:mouseenter={() => (hoveredCodingCell = { label: d.label, value: val, editor: ed, ai })}
                                on:mouseleave={() => (hoveredCodingCell = null)}
                            />
                        {/each}
                    {/each}
                </svg>
            </div>
        </div>
    </div>
    {:else}
        <div
            class="relative mt-4 overflow-hidden rounded-lg border-2 border-outline bg-surface-variant px-6 py-12 md:px-10 md:py-14"
        >
            <svg
                aria-hidden="true"
                viewBox="0 0 800 180"
                preserveAspectRatio="none"
                class="pointer-events-none absolute inset-0 h-full w-full opacity-35"
            >
                <defs>
                    <linearGradient
                        id="stats-unavailable-fill"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                    >
                        <stop offset="0%" stop-color="#9ccfd8" stop-opacity="0.18" />
                        <stop offset="100%" stop-color="#9ccfd8" stop-opacity="0" />
                    </linearGradient>
                </defs>
                <line
                    x1="0"
                    y1="45"
                    x2="800"
                    y2="45"
                    stroke="#403d52"
                    stroke-dasharray="4 6"
                    stroke-width="1"
                />
                <line
                    x1="0"
                    y1="90"
                    x2="800"
                    y2="90"
                    stroke="#403d52"
                    stroke-dasharray="4 6"
                    stroke-width="1"
                />
                <line
                    x1="0"
                    y1="135"
                    x2="800"
                    y2="135"
                    stroke="#403d52"
                    stroke-dasharray="4 6"
                    stroke-width="1"
                />
                <path
                    d="M0 142 C 90 142, 130 118, 210 124 C 290 130, 340 150, 420 138 C 500 126, 560 112, 640 122 C 710 130, 755 138, 800 138 L 800 180 L 0 180 Z"
                    fill="url(#stats-unavailable-fill)"
                />
                <path
                    d="M0 142 C 90 142, 130 118, 210 124 C 290 130, 340 150, 420 138 C 500 126, 560 112, 640 122 C 710 130, 755 138, 800 138"
                    fill="none"
                    stroke="#31748f"
                    stroke-width="1.75"
                    stroke-dasharray="6 6"
                />
            </svg>

            <div class="relative z-10 flex flex-col items-center text-center gap-3">
                <div
                    class="flex h-11 w-11 items-center justify-center rounded-full border border-outline bg-surface text-primary shadow-sm"
                >
                    <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="19"
                        height="19"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        aria-hidden="true"
                    >
                        <path d="M6 18v-5" />
                        <path d="M12 18V8" />
                        <path d="M18 18v-8" />
                    </svg>
                </div>
                <div class="space-y-1.5">
                    <p class="text-base sm:text-lg font-medium text-on-surface">
                        stats are not available right now
                    </p>
                    <p
                        class="text-xs sm:text-sm text-on-surface-variant max-w-md mx-auto leading-relaxed"
                    >
                        activity graphs, language breakdowns, and commit heatmaps
                        will be back later.
                    </p>
                </div>
                <div
                    class="mt-2 flex flex-wrap justify-center gap-2 text-[11px] text-on-surface-variant"
                >
                    <span
                        class="rounded-full border border-outline bg-surface/75 px-3 py-0.5"
                        >activity</span
                    >
                    <span
                        class="rounded-full border border-outline bg-surface/75 px-3 py-0.5"
                        >languages</span
                    >
                    <span
                        class="rounded-full border border-outline bg-surface/75 px-3 py-0.5"
                        >commits</span
                    >
                </div>
            </div>
        </div>
    {/if}
</div>

<style>
    :global(.fill-surface-content) {
        fill: var(--color-on-surface-variant);
    }

    .chart-touch-scroll {
        touch-action: pan-y;
    }

    :global(#stats .TooltipContext) {
        touch-action: pan-y !important;
    }

    :global(#stats svg text) {
        user-select: none;
        -webkit-user-select: none;
        pointer-events: none;
    }
</style>
