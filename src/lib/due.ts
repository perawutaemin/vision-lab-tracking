import { todayStr } from "./daily";

/** Due dates are stored as UTC midnight of a YYYY-MM-DD day; compare as day strings in Thai time. */
export type DueKind = "overdue" | "today" | "tomorrow" | "soon" | "later";

const DAY = 86_400_000;
export const dueDay = (due: string | Date) => (typeof due === "string" ? due : due.toISOString()).slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);

/** How urgent a card is. Done cards are never late. */
export function dueStatus(due: string | Date | null | undefined, status: string, today = todayStr()): { kind: DueKind; days: number } | null {
  if (!due || status === "DONE") return null;
  const days = daysBetween(today, dueDay(due));
  const kind: DueKind = days < 0 ? "overdue" : days === 0 ? "today" : days === 1 ? "tomorrow" : days <= 7 ? "soon" : "later";
  return { kind, days };
}

export function dueLabel(due: string | Date, status: string, today = todayStr()) {
  const short = new Date(dueDay(due)).toLocaleDateString("th-TH", { day: "numeric", month: "short", timeZone: "UTC" });
  const s = dueStatus(due, status, today);
  if (!s) return short;
  if (s.kind === "overdue") return `เลยกำหนด ${-s.days} วัน`;
  if (s.kind === "today") return "ส่งวันนี้";
  if (s.kind === "tomorrow") return "ส่งพรุ่งนี้";
  return short;
}

/** Tailwind classes for a due chip. */
export function dueTone(due: string | Date, status: string, today = todayStr()) {
  const s = dueStatus(due, status, today);
  if (!s) return status === "DONE" ? "text-neutral-400 line-through" : "text-neutral-500";
  if (s.kind === "overdue") return "rounded-full bg-red-50 px-1.5 font-medium text-red-700 dark:bg-red-500/15 dark:text-red-300";
  if (s.kind === "today" || s.kind === "tomorrow") return "rounded-full bg-amber-50 px-1.5 font-medium text-amber-800 dark:bg-amber-500/15 dark:text-amber-300";
  return "text-neutral-500";
}
