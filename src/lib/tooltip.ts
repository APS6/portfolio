// One floating tooltip for all plots, including touch and keyboard inspection.
const tip = document.createElement("div");
tip.id = "chart-tip";
tip.className = "fixed z-20 pointer-events-none whitespace-pre-line wrap-anywhere max-w-[min(22rem,calc(100vw-16px))] text-[0.9rem] leading-[1.65] w-max py-[0.7rem] px-4 bg-surface text-on-surface border border-secondary rounded-[0.85rem] shadow-[0_5px_25px_#0005]";
tip.setAttribute("role", "tooltip");
tip.hidden = true;
document.body.append(tip);
let active: Element | undefined;
let cleanup: (() => void) | undefined;

export function hideTip() {
  active?.removeAttribute("aria-describedby");
  cleanup?.();
  active = undefined;
  cleanup = undefined;
  tip.hidden = true;
}

export type TipRow = string | { name: string; value: string; color: string };
export function showTip(target: Element, lines: TipRow[], x: number, y: number, onHide?: () => void) {
  if (target !== active) hideTip();
  active = target;
  cleanup = onHide;
  target.setAttribute("aria-describedby", tip.id);
  tip.replaceChildren(
    ...lines.map((line) => {
      const row = document.createElement("div");
      if (typeof line === "string") row.textContent = line;
      else {
        row.className = "tip-row flex gap-[0.55rem] items-center";
        row.style.setProperty("--tone", line.color);
        const value = document.createElement("span");
        value.className = "whitespace-nowrap ml-auto pl-4 text-(--tone)";
        value.textContent = line.value;
        row.append(line.name, value);
      }
      return row;
    }),
  );
  tip.hidden = false;
  const { width, height } = tip.getBoundingClientRect();
  const left = x + 15 + width < innerWidth ? x + 15 : x - width - 15;
  const top = y - height - 12 > 0 ? y - height - 12 : y + 18;
  tip.style.left = Math.max(8, Math.min(left, innerWidth - width - 8)) + "px";
  tip.style.top = Math.max(8, Math.min(top, innerHeight - height - 8)) + "px";
}

export function hoverTip(target: HTMLElement | SVGElement, lines: TipRow[]) {
  const show = () => {
    const box = target.getBoundingClientRect();
    showTip(target, lines, box.left + box.width / 2, box.top);
  };
  target.onfocus = show;
  target.onpointerenter = target.onclick = show;
  target.onblur = target.onpointerleave = hideTip;
}
window.addEventListener("scroll", hideTip, { passive: true });
window.addEventListener("resize", hideTip);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") hideTip();
});
document.addEventListener(
  "pointerdown",
  (e) => {
    if (!active?.contains(e.target as Node)) hideTip();
  },
  true,
);
