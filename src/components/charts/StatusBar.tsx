import { STATUSES } from "@/lib/ui";

// Ordinal ramp (validated): later stage = further along = darker in light mode.
const FILL = ["var(--progress-1)", "var(--progress-2)", "var(--progress-3)", "var(--progress-4)"];
// Text on the block: the lightest step needs dark ink, the rest take white (dark mode flips the ramp).
const INK = [
  "text-neutral-900 dark:text-white",
  "text-white dark:text-white",
  "text-white dark:text-neutral-900",
  "text-white dark:text-neutral-900",
];

/**
 * One whole (cards) split by stage, To Do → Done. A tall segmented bar instead of a pie:
 * the stages are ordered and their sizes are often close, which a pie hides.
 */
export function StatusBar({ counts, label }: { counts: Record<string, number>; label: string }) {
  const total = STATUSES.reduce((n, s) => n + (counts[s.key] ?? 0), 0);
  if (total === 0) return <p className="py-3 text-sm text-neutral-400">ยังไม่มีการ์ด</p>;
  const parts = STATUSES.map((s, i) => ({ ...s, n: counts[s.key] ?? 0, i })).filter((p) => p.n > 0);
  const summary = parts.map((p) => `${p.label} ${p.n}`).join(", ");

  return (
    <div>
      <div role="img" aria-label={`${label}: ${summary} จากทั้งหมด ${total}`} className="flex h-7 gap-0.5">
        {parts.map((p) => {
          const pct = (p.n / total) * 100;
          return (
            <div
              key={p.key}
              title={`${p.label}: ${p.n} การ์ด (${Math.round(pct)}%)`}
              className={`flex min-w-0 items-center rounded px-2 text-xs font-semibold ${INK[p.i]}`}
              style={{ width: `${pct}%`, background: FILL[p.i] }}
            >
              {/* Print the count only where it fits. */}
              {pct >= 9 && <span className="truncate">{p.n}</span>}
            </div>
          );
        })}
      </div>
      <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-600 dark:text-neutral-400">
        {STATUSES.map((s, i) => (
          <li key={s.key} className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: FILL[i] }} />
            {s.label}
            {/* The legend repeats a number only when its block is too small to print it. */}
            {((counts[s.key] ?? 0) / total) * 100 < 9 && <span className="tabular-nums text-neutral-400">{counts[s.key] ?? 0}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
