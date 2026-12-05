import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { DailyEditor } from "@/components/DailyEditor";
import { DailyEntryList } from "@/components/DailyEntryList";
import { prisma } from "@/lib/db";
import { isDateStr, isMonthStr, monthGrid, shiftMonth, thaiDateLabel, thaiMonthLabel, todayStr } from "@/lib/daily";
import { avatarUrl } from "@/lib/ui";
import { FitToViewport } from "@/components/FitToViewport";

const WEEKDAYS = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"];

type Person = { id: string; name: string; avatarKey: string | null };

export async function DailyTab({
  groupId,
  me,
  isAdmin,
  people,
  month: monthParam,
  date: dateParam,
  readOnly = false,
}: {
  groupId: string;
  me: { id: string };
  isAdmin: boolean;
  /** Members expected to write (shown in "ยังไม่ได้เขียน"). */
  people: Person[];
  month?: string;
  date?: string;
  /** Closed project: browse only. */
  readOnly?: boolean;
}) {
  const today = todayStr();
  const date = isDateStr(dateParam) ? dateParam : today;
  const month = isMonthStr(monthParam) ? monthParam : date.slice(0, 7);
  const cells = monthGrid(month);

  const [monthLogs, dayLogs] = await Promise.all([
    prisma.dailyLog.findMany({
      where: { groupId, date: { gte: cells[0].date, lte: cells[cells.length - 1].date } },
      select: { date: true, user: { select: { id: true, name: true, avatarKey: true } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.dailyLog.findMany({
      where: { groupId, date },
      include: { user: { select: { id: true, name: true, avatarKey: true } } },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  const byDate = new Map<string, Person[]>();
  for (const l of monthLogs) byDate.set(l.date, [...(byDate.get(l.date) ?? []), l.user]);

  const mine = dayLogs.find((l) => l.userId === me.id);
  const wrote = new Set(dayLogs.map((l) => l.userId));
  const missing = date <= today ? people.filter((p) => !wrote.has(p.id)) : [];
  const href = (q: { month?: string; date?: string }) => {
    const p = new URLSearchParams({ tab: "daily", month: q.month ?? month, ...(q.date ? { date: q.date } : { date }) });
    return `/groups/${groupId}?${p}`;
  };

  return (
    <FitToViewport className="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
      {/* Calendar */}
      <section className="card flex flex-col p-4 sm:p-5 lg:min-h-0">
        <div className="mb-4 flex shrink-0 items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-semibold">
            <CalendarDays size={18} className="text-neutral-400" />
            {thaiMonthLabel(month)}
          </h2>
          <div className="flex items-center gap-1">
            <Link href={href({ month: shiftMonth(month, -1) })} aria-label="เดือนก่อน" className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800">
              <ChevronLeft size={18} />
            </Link>
            <Link href={href({ month: today.slice(0, 7), date: today })} className="rounded-full px-3 py-1 text-xs font-medium text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800">
              วันนี้
            </Link>
            <Link href={href({ month: shiftMonth(month, 1) })} aria-label="เดือนถัดไป" className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800">
              <ChevronRight size={18} />
            </Link>
          </div>
        </div>

        <div className="grid shrink-0 grid-cols-7 gap-1 text-center text-[11px] font-medium text-neutral-400">
          {WEEKDAYS.map((d) => (
            <div key={d} className="py-1">{d}</div>
          ))}
        </div>
        {/* Week rows share the remaining height on desktop */}
        <div className="grid grid-cols-7 gap-1 lg:min-h-0 lg:flex-1" style={{ gridTemplateRows: `repeat(${cells.length / 7}, minmax(0, 1fr))` }}>
          {cells.map((c) => {
            const writers = byDate.get(c.date) ?? [];
            const selected = c.date === date;
            const isToday = c.date === today;
            const future = c.date > today;
            return (
              <Link
                key={c.date}
                href={href({ date: c.date, month })}
                aria-current={selected ? "date" : undefined}
                title={writers.length ? `${writers.length} คนเขียนแล้ว: ${writers.map((w) => w.name).join(", ")}` : undefined}
                className={`flex aspect-square min-h-14 min-w-0 flex-col overflow-hidden rounded-xl p-1.5 text-left transition sm:aspect-[4/3] lg:aspect-auto lg:min-h-0 ${
                  selected
                    ? "bg-brand-blue/10 text-brand-blue ring-2 ring-brand-blue dark:bg-brand-blue/20 dark:text-blue-300"
                    : writers.length
                      ? "bg-brand-blue/[0.07] hover:bg-brand-blue/[0.12]"
                      : "hover:bg-neutral-100 dark:hover:bg-neutral-800"
                } ${!c.inMonth && !selected ? "opacity-35" : ""} ${future && !selected ? "text-neutral-400" : ""} ${
                  isToday && !selected ? "ring-1 ring-brand-blue" : ""
                }`}
              >
                <span className={`text-xs ${isToday || selected ? "font-bold" : "font-medium"}`}>{c.day}</span>
                {writers.length > 0 && (
                  // Two faces + a count, clipped to the cell so busy days never spill into neighbours.
                  <span className="mt-auto flex min-w-0 items-center overflow-hidden">
                    <span className="flex shrink-0 -space-x-1.5">
                      {writers.slice(0, 2).map((w) => (
                        <span key={w.id} className="rounded-full ring-2 ring-white dark:ring-neutral-900">
                          <Avatar name={w.name} src={avatarUrl(w.avatarKey)} size="sm" />
                        </span>
                      ))}
                    </span>
                    {writers.length > 2 && <span className="ml-0.5 truncate text-[10px] font-semibold tabular-nums">+{writers.length - 2}</span>}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      </section>

      {/* Selected day */}
      {/* On desktop the day panel fits the screen; only the entry list scrolls inside it. */}
      <section className="card flex flex-col p-4 sm:p-5 lg:min-h-0">
        <div className="mb-4 shrink-0">
          <h2 className="font-semibold">{thaiDateLabel(date)}</h2>
          <p className="text-xs text-neutral-500">
            {date === today ? "วันนี้ · " : ""}เขียนแล้ว {dayLogs.length} คน
          </p>
        </div>

        <div className="shrink-0">
          {readOnly ? null : date <= today ? (
            <DailyEditor groupId={groupId} date={date} initial={mine?.content ?? ""} />
          ) : (
            <p className="rounded-xl bg-neutral-50 px-3 py-2 text-sm text-neutral-500 dark:bg-neutral-800/50">วันนี้ยังมาไม่ถึง เขียนล่วงหน้าไม่ได้</p>
          )}
        </div>

        <div className="-mx-1 mt-3 min-h-0 flex-1 overflow-y-auto px-1">
          <DailyEntryList
            meId={me.id}
            canModerate={isAdmin && !readOnly}
            entries={dayLogs.map((l) => ({
              id: l.id,
              userId: l.userId,
              name: l.user.name,
              avatar: avatarUrl(l.user.avatarKey),
              content: l.content,
              time: l.updatedAt.toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" }),
              edited: l.updatedAt.getTime() - l.createdAt.getTime() > 1000,
            }))}
          />
        </div>

        {missing.length > 0 && !readOnly && (
          <div className="mt-3 shrink-0 border-t border-neutral-100 pt-3 dark:border-neutral-800">
            <p className="mb-2 text-xs font-medium text-neutral-500">ยังไม่ได้เขียน ({missing.length})</p>
            {/* Faces only (names on hover) so a big group doesn't take several lines. */}
            <div className="flex flex-wrap gap-1" title={missing.map((p) => p.name).join(", ")}>
              {missing.map((p) => (
                <span key={p.id} className="rounded-full ring-2 ring-white dark:ring-neutral-900">
                  <Avatar name={p.name} src={avatarUrl(p.avatarKey)} />
                </span>
              ))}
            </div>
          </div>
        )}
      </section>
    </FitToViewport>
  );
}
