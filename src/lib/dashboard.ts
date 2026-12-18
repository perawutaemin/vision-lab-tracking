import { prisma } from "./db";
import { todayStr } from "./daily";

const DAY = 86_400_000;
export const TREND_WEEKS = 12;

export type WeekPoint = { start: string; created: number; completed: number };
export type Trend = { mine: WeekPoint[]; all: WeekPoint[] };

/** Monday (YYYY-MM-DD, Thai time) of the week containing `day`. */
function mondayOf(day: string) {
  const t = Date.parse(day);
  const dow = new Date(t).getUTCDay(); // 0 = Sunday
  return new Date(t - ((dow + 6) % 7) * DAY).toISOString().slice(0, 10);
}

/**
 * Cards created vs cards finished per week for the last TREND_WEEKS weeks (Mon–Sun, Thai time),
 * for "mine" (cards I'm assigned to) and "all" (every group I can see, closed projects included:
 * history stays history).
 */
export async function weeklyTrend(userId: string, groupIds: string[] | "all"): Promise<Trend> {
  const firstMonday = Date.parse(mondayOf(todayStr())) - (TREND_WEEKS - 1) * 7 * DAY;
  const since = new Date(firstMonday - DAY); // a day of slack for the time zone shift
  const starts = Array.from({ length: TREND_WEEKS }, (_, i) => new Date(firstMonday + i * 7 * DAY).toISOString().slice(0, 10));

  const tasks = await prisma.task.findMany({
    where: {
      ...(groupIds === "all" ? {} : { groupId: { in: groupIds } }),
      OR: [{ createdAt: { gte: since } }, { completedAt: { gte: since } }],
    },
    select: { createdAt: true, completedAt: true, assignees: { where: { id: userId }, select: { id: true } } },
  });

  const empty = () => starts.map((start) => ({ start, created: 0, completed: 0 }));
  const mine = empty();
  const all = empty();
  const index = (d: Date) => {
    const i = Math.floor((Date.parse(mondayOf(todayStr(d))) - firstMonday) / (7 * DAY));
    return i >= 0 && i < TREND_WEEKS ? i : -1;
  };
  for (const t of tasks) {
    const isMine = t.assignees.length > 0;
    const c = index(t.createdAt);
    if (c >= 0) {
      all[c].created++;
      if (isMine) mine[c].created++;
    }
    if (t.completedAt) {
      const d = index(t.completedAt);
      if (d >= 0) {
        all[d].completed++;
        if (isMine) mine[d].completed++;
      }
    }
  }
  return { mine, all };
}
