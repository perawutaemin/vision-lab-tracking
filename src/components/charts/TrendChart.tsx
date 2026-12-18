"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Table2, LineChart } from "lucide-react";
import type { Trend, WeekPoint } from "@/lib/dashboard";

const SERIES = [
  { key: "completed", label: "ทำเสร็จ", color: "var(--series-done)" },
  { key: "created", label: "งานใหม่", color: "var(--series-new)" },
] as const;

const H = 200; // plot height
const M = { top: 12, right: 84, bottom: 28, left: 32 };

const dayLabel = (iso: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) =>
  new Date(iso).toLocaleDateString("th-TH", { ...opts, timeZone: "UTC" });
const weekRange = (start: string) => {
  const end = new Date(Date.parse(start) + 6 * 86_400_000).toISOString().slice(0, 10);
  return `${dayLabel(start)} – ${dayLabel(end)}`;
};

/** Clean integer ticks: 0 … max in 3–5 steps. */
function ticks(max: number) {
  const top = Math.max(4, max);
  const step = [1, 2, 5, 10, 20, 25, 50, 100].find((s) => top / s <= 4) ?? Math.ceil(top / 4);
  const n = Math.ceil(top / step);
  return Array.from({ length: n + 1 }, (_, i) => i * step);
}

/**
 * Weekly "new cards" vs "finished cards" lines with a crosshair tooltip (mouse, touch, ←/→ keys)
 * and a table view. Scope toggles between my cards and every group I can see.
 */
export function TrendChart({ trend }: { trend: Trend }) {
  const [scope, setScope] = useState<"mine" | "all">("mine");
  const [table, setTable] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const [width, setWidth] = useState(640);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [table]);

  const data: WeekPoint[] = trend[scope];
  // Plain-language reading of the last 4 weeks: is the backlog growing or shrinking?
  const recent = data.slice(-4);
  const r4 = { done: recent.reduce((n, d) => n + d.completed, 0), added: recent.reduce((n, d) => n + d.created, 0) };
  const net = r4.added - r4.done;
  const totals = { completed: data.reduce((n, d) => n + d.completed, 0), created: data.reduce((n, d) => n + d.created, 0) };
  const yTicks = useMemo(() => ticks(Math.max(...data.map((d) => Math.max(d.created, d.completed)))), [data]);
  const yMax = yTicks[yTicks.length - 1];
  const plotW = width - M.left - M.right;
  const x = (i: number) => M.left + (data.length === 1 ? plotW / 2 : (i * plotW) / (data.length - 1));
  const y = (v: number) => M.top + H - (v / yMax) * H;
  const path = (k: "created" | "completed") => data.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d[k]).toFixed(1)}`).join("");

  // End labels only when they don't collide; otherwise the legend carries identity.
  const last = data[data.length - 1];
  const endGap = Math.abs(y(last.completed) - y(last.created));
  const showEndLabels = endGap >= 16;

  // X labels: every other week on wide charts, every 3rd on narrow ones.
  const every = plotW < 420 ? 3 : 2;

  function indexAt(clientX: number) {
    const rect = boxRef.current!.getBoundingClientRect();
    const px = clientX - rect.left - M.left;
    return Math.max(0, Math.min(data.length - 1, Math.round((px / plotW) * (data.length - 1))));
  }

  const h = hover !== null ? data[hover] : null;
  // Beside the crosshair (never on top of the points); flips to the left near the right edge.
  const TIP_W = 160;
  const tipLeft = hover === null ? 0 : x(hover) + 12 + TIP_W > width ? x(hover) - 12 - TIP_W : x(hover) + 12;

  return (
    <section className="card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">ทำงานทันไหม?</h2>
          <p className="mt-0.5 text-xs text-neutral-500">
            จำนวนงานที่ทำเสร็จ เทียบกับงานใหม่ที่เข้ามา รายสัปดาห์ · {scope === "mine" ? "เฉพาะงานที่คุณรับผิดชอบ" : "ทุกกลุ่มที่คุณอยู่"}
          </p>
          <p className="mt-2 text-sm text-neutral-700 dark:text-neutral-300">
            4 สัปดาห์ล่าสุด ทำเสร็จ <b className="font-semibold">{r4.done}</b> งาน มีงานใหม่ <b className="font-semibold">{r4.added}</b> งาน ·{" "}
            {net > 0 ? `งานค้างเพิ่มขึ้น ${net} งาน` : net < 0 ? `งานค้างลดลง ${-net} งาน` : "งานค้างเท่าเดิม"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div role="tablist" aria-label="ขอบเขต" className="inline-flex rounded-full bg-neutral-100 p-0.5 text-xs dark:bg-neutral-800">
            {(
              [
                ["mine", "งานของฉัน"],
                ["all", "ทั้งกลุ่ม"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                role="tab"
                aria-selected={scope === k}
                onClick={() => setScope(k)}
                className={`rounded-full px-3 py-1 font-medium transition ${
                  scope === k ? "bg-white text-neutral-900 shadow-sm dark:bg-neutral-900 dark:text-neutral-100" : "text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setTable((t) => !t)}
            aria-pressed={table}
            title={table ? "ดูเป็นกราฟ" : "ดูเป็นตาราง"}
            aria-label={table ? "ดูเป็นกราฟ" : "ดูเป็นตาราง"}
            className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
          >
            {table ? <LineChart size={16} /> : <Table2 size={16} />}
          </button>
        </div>
      </div>

      {/* Legend (always shown: two series) */}
      <div className="mt-3 flex gap-4 text-xs text-neutral-600 dark:text-neutral-400">
        {SERIES.map((s) => (
          <span key={s.key} className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded-full" style={{ background: s.color }} />
            {s.label}
          </span>
        ))}
      </div>

      {table ? (
        <div className="mt-3 max-h-80 overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-white text-xs text-neutral-500 dark:bg-neutral-900">
              <tr className="text-left">
                <th className="py-2 font-medium">สัปดาห์</th>
                <th className="py-2 text-right font-medium">งานใหม่</th>
                <th className="py-2 text-right font-medium">ทำเสร็จ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 tabular-nums dark:divide-neutral-800">
              {[...data].reverse().map((d) => (
                <tr key={d.start}>
                  <td className="py-1.5">{weekRange(d.start)}</td>
                  <td className="py-1.5 text-right">{d.created}</td>
                  <td className="py-1.5 text-right">{d.completed}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div ref={boxRef} className="relative mt-2 select-none">
          <svg
            width={width}
            height={H + M.top + M.bottom}
            role="img"
            tabIndex={0}
            aria-label={`กราฟเส้น 12 สัปดาห์: ทำเสร็จรวม ${totals.completed} งาน งานใหม่รวม ${totals.created} งาน ใช้ลูกศรซ้ายขวาเพื่ออ่านทีละสัปดาห์`}
            className="block overflow-visible outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/40 rounded-lg"
            onPointerMove={(e) => setHover(indexAt(e.clientX))}
            onPointerDown={(e) => setHover(indexAt(e.clientX))}
            onPointerLeave={() => setHover(null)}
            onFocus={() => setHover(data.length - 1)}
            onBlur={() => setHover(null)}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft") setHover((i) => Math.max(0, (i ?? data.length) - 1));
              if (e.key === "ArrowRight") setHover((i) => Math.min(data.length - 1, (i ?? -1) + 1));
              if (e.key === "Escape") (e.currentTarget as SVGElement).blur();
            }}
          >
            {/* Grid + y ticks */}
            {yTicks.map((t) => (
              <g key={t}>
                <line x1={M.left} x2={M.left + plotW} y1={y(t)} y2={y(t)} stroke="var(--chart-grid)" strokeWidth={1} shapeRendering="crispEdges" />
                <text x={M.left - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill="var(--chart-axis)" style={{ fontVariantNumeric: "tabular-nums" }}>
                  {t}
                </text>
              </g>
            ))}
            {/* X labels */}
            {data.map((d, i) =>
              (data.length - 1 - i) % every === 0 ? (
                <text key={d.start} x={x(i)} y={M.top + H + 18} textAnchor="middle" fontSize={11} fill="var(--chart-axis)">
                  {dayLabel(d.start)}
                </text>
              ) : null,
            )}

            {/* Crosshair */}
            {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={M.top} y2={M.top + H} stroke="var(--chart-axis)" strokeOpacity={0.35} strokeWidth={1} />}

            {/* Lines */}
            {SERIES.map((s) => (
              <path key={s.key} d={path(s.key)} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            ))}

            {/* End dots + direct labels (or hovered dots) */}
            {SERIES.map((s) => {
              const i = hover ?? data.length - 1;
              const v = data[i][s.key];
              return (
                <g key={s.key}>
                  <circle cx={x(i)} cy={y(v)} r={4} fill={s.color} stroke="var(--chart-surface)" strokeWidth={2} />
                  {hover === null && showEndLabels && (
                    <text x={x(i) + 10} y={y(v)} dy="0.32em" fontSize={12} fill="currentColor" className="text-neutral-700 dark:text-neutral-300">
                      {s.label} {v}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>

          {/* Tooltip */}
          {h && (
            <div
              className="pointer-events-none absolute top-0 z-10 w-40 rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-neutral-700 dark:bg-neutral-900"
              style={{ left: tipLeft }}
              role="status"
            >
              <p className="font-medium text-neutral-800 dark:text-neutral-200">{weekRange(h.start)}</p>
              {SERIES.map((s) => (
                <p key={s.key} className="mt-1 flex items-center gap-2 text-neutral-600 dark:text-neutral-400">
                  <span className="h-0.5 w-3 rounded-full" style={{ background: s.color }} />
                  {s.label}
                  <span className="ml-auto font-semibold tabular-nums text-neutral-900 dark:text-neutral-100">{h[s.key]}</span>
                </p>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
