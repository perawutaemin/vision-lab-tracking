import Link from "next/link";
import { AlertCircle, ArrowRight, ArrowUpRight } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isMainAdmin, visibleGroupIds } from "@/lib/permissions";
import { STATUSES, groupColor } from "@/lib/ui";
import { todayStr } from "@/lib/daily";
import { dueLabel, dueStatus, dueTone } from "@/lib/due";
import { taskHref } from "@/lib/activity";
import { weeklyTrend } from "@/lib/dashboard";
import { ChecklistProgress } from "@/components/Checklist";
import { StatusBar } from "@/components/charts/StatusBar";
import { TrendChart } from "@/components/charts/TrendChart";

const DAY = 86_400_000;

export default async function DashboardPage() {
  const me = await requireUser();
  const admin = isMainAdmin(me);
  const ids = await visibleGroupIds(me);
  const today = todayStr();
  const now = new Date();

  // "My" cards: assigned to me, in projects that are still open and that I can see.
  const inMyGroups = ids === "all" ? { closedAt: null } : { id: { in: ids }, closedAt: null };
  const mine = { assignees: { some: { id: me.id } }, group: inMyGroups };

  const [open, myByStatus, doneThisWeek, groups, trend, ungrouped] = await Promise.all([
    prisma.task.findMany({
      where: { ...mine, status: { not: "DONE" } },
      select: {
        id: true,
        title: true,
        status: true,
        dueDate: true,
        groupId: true,
        updatedAt: true,
        group: { select: { name: true, color: true } },
        checklist: { select: { done: true } },
      },
    }),
    prisma.task.groupBy({ by: ["status"], where: mine, _count: true }),
    prisma.task.count({ where: { ...mine, status: "DONE", completedAt: { gte: new Date(now.getTime() - 7 * DAY) } } }),
    prisma.group.findMany({
      where: inMyGroups,
      orderBy: { name: "asc" },
      select: { id: true, name: true, color: true, tasks: { select: { status: true } } },
    }),
    weeklyTrend(me.id, ids),
    admin ? prisma.user.count({ where: { role: { not: "ADMIN" }, memberships: { none: {} } } }) : Promise.resolve(0),
  ]);

  // Next up: overdue first, then by due date, then undated by last activity.
  const rank = (t: (typeof open)[number]) => {
    const s = dueStatus(t.dueDate, t.status, today);
    return s ? s.days : Number.POSITIVE_INFINITY;
  };
  const nextUp = [...open].sort((a, b) => rank(a) - rank(b) || b.updatedAt.getTime() - a.updatedAt.getTime()).slice(0, 6);
  const overdue = open.filter((t) => dueStatus(t.dueDate, t.status, today)?.kind === "overdue").length;
  const dueSoon = open.filter((t) => {
    const s = dueStatus(t.dueDate, t.status, today);
    return s && s.days >= 0 && s.days <= 7;
  }).length;
  const myCounts = Object.fromEntries(myByStatus.map((b) => [b.status, b._count]));
  const firstName = me.name.split(/\s+/).find((w) => !/\.$/.test(w)) ?? me.name; // skip titles like ผศ.ดร.

  return (
    <>
      <header className="mb-8">
        <p className="text-sm text-neutral-500">
          {now.toLocaleDateString("th-TH", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Bangkok" })}
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">สวัสดี {firstName}</h1>
        <p className="mt-2 text-[15px] text-neutral-600 dark:text-neutral-400">
          {open.length === 0 ? (
            "ตอนนี้คุณไม่มีงานค้าง"
          ) : (
            <>
              ตอนนี้คุณมีงานค้าง <b className="font-semibold text-neutral-900 dark:text-neutral-100">{open.length} งาน</b>
              {overdue > 0 ? (
                <>
                  {" "}· เลยกำหนดแล้ว <b className="font-semibold text-red-700 dark:text-red-400">{overdue} งาน</b>
                </>
              ) : dueSoon > 0 ? (
                <> · ต้องส่งภายใน 7 วัน {dueSoon} งาน</>
              ) : (
                <> · ยังไม่มีงานเลยกำหนด</>
              )}
            </>
          )}
        </p>
      </header>

      {ungrouped > 0 && (
        <Link
          href="/users?group=none"
          className="mb-6 flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3 text-sm text-amber-900 transition hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
        >
          <AlertCircle size={16} className="shrink-0" />
          มีสมาชิก {ungrouped} คนที่ยังไม่มีกลุ่ม
          <ArrowUpRight size={15} className="ml-auto" />
        </Link>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-5">
        {/* Next up */}
        <section className="card p-5 lg:col-span-3">
          <h2 className="font-semibold">งานที่ควรทำก่อน</h2>
          <p className="mt-0.5 text-xs text-neutral-500">เรียงตามกำหนดส่ง งานที่เลยกำหนดอยู่บนสุด · กดเพื่อเปิดงาน</p>
          {nextUp.length === 0 ? (
            <p className="py-12 text-center text-sm text-neutral-400">ไม่มีงานค้าง เมื่อมีคนมอบหมายงานให้คุณ งานจะขึ้นที่นี่</p>
          ) : (
            <ul className="mt-3 divide-y divide-neutral-100 dark:divide-neutral-800">
              {nextUp.map((t) => {
                const st = STATUSES.find((s) => s.key === t.status);
                return (
                  <li key={t.id}>
                    <Link
                      href={taskHref(t.groupId, t.id) ?? "/my-tasks"}
                      className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-2.5 transition hover:bg-neutral-50 dark:hover:bg-neutral-800/50"
                    >
                      <span className={`h-2 w-2 shrink-0 rounded-full ${st?.dot ?? "bg-neutral-300"}`} title={st?.label} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm">{t.title}</span>
                        <span className="mt-0.5 flex items-center gap-3 text-xs text-neutral-500">
                          {t.group && (
                            <span className="inline-flex min-w-0 items-center gap-1">
                              <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${groupColor(t.group.color).dot}`} />
                              <span className="truncate">{t.group.name}</span>
                            </span>
                          )}
                          <span>{st?.label}</span>
                          <ChecklistProgress items={t.checklist} />
                        </span>
                      </span>
                      {t.dueDate && <span className={`shrink-0 text-xs ${dueTone(t.dueDate, t.status, today)}`}>{dueLabel(t.dueDate, t.status, today)}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        {/* My work at a glance */}
        <section className="card p-5 lg:col-span-2">
          <h2 className="font-semibold">สรุปงานของฉัน</h2>
          <div className="mt-4 flex items-end gap-3">
            <p className="text-5xl font-semibold leading-none tracking-tight">{open.length}</p>
            <p className="pb-1 text-sm text-neutral-500">งานที่ยังไม่เสร็จ</p>
          </div>

          <dl className="mt-5 grid grid-cols-3 divide-x divide-neutral-100 border-y border-neutral-100 py-3 text-sm dark:divide-neutral-800 dark:border-neutral-800">
            <div className="pr-3">
              <dt className="flex items-center gap-1 text-xs text-neutral-500">
                {overdue > 0 && <AlertCircle size={12} className="text-red-600 dark:text-red-400" aria-hidden />}
                เลยกำหนดแล้ว
              </dt>
              <dd className="mt-0.5 text-xl font-semibold">{overdue}</dd>
            </div>
            <div className="px-3">
              <dt className="text-xs text-neutral-500" title="ครบกำหนดภายใน 7 วันข้างหน้า">ต้องส่งใน 7 วัน</dt>
              <dd className="mt-0.5 text-xl font-semibold">{dueSoon}</dd>
            </div>
            <div className="pl-3">
              <dt className="text-xs text-neutral-500" title="ทำเสร็จในช่วง 7 วันที่ผ่านมา">เสร็จ 7 วันล่าสุด</dt>
              <dd className="mt-0.5 text-xl font-semibold">{doneThisWeek}</dd>
            </div>
          </dl>

          <div className="mt-5">
            <p className="mb-2 text-xs text-neutral-500">งานทั้งหมดของฉันอยู่ขั้นไหนบ้าง (รวมที่เสร็จแล้ว)</p>
            <StatusBar counts={myCounts} label="งานทั้งหมดของฉันแยกตามขั้นตอน" />
          </div>

          <Link href="/my-tasks" className="mt-5 inline-flex items-center gap-1 text-sm text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100">
            ดูงานของฉันทั้งหมด <ArrowRight size={14} />
          </Link>
        </section>

      </div>

      <div className="mt-6">
        <TrendChart trend={trend} />
      </div>

      {/* Projects: one meter per group */}
      <section className="card mt-6 p-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-semibold">ความคืบหน้าแต่ละโปรเจ็ค</h2>
            <p className="mt-0.5 text-xs text-neutral-500">งานที่เสร็จแล้ว เทียบกับงานทั้งหมดในโปรเจ็ค</p>
          </div>
          <Link href="/groups" className="text-sm text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100">
            ดูทั้งหมด
          </Link>
        </div>
        {groups.length === 0 ? (
          <p className="py-8 text-center text-sm text-neutral-400">ยังไม่มีโปรเจ็คที่กำลังดำเนินการ</p>
        ) : (
          <ul className="mt-3 divide-y divide-neutral-100 dark:divide-neutral-800">
            {groups.map((g) => {
              const total = g.tasks.length;
              const doneN = g.tasks.filter((t) => t.status === "DONE").length;
              const pct = total ? Math.round((doneN / total) * 100) : 0;
              return (
                <li key={g.id}>
                  <Link
                    href={`/groups/${g.id}`}
                    className="-mx-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 rounded-xl px-2 py-3 transition hover:bg-neutral-50 sm:grid-cols-[14rem_minmax(0,1fr)_7rem] dark:hover:bg-neutral-800/50"
                    title={`${g.name}: เสร็จ ${doneN} จาก ${total} งาน`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${groupColor(g.color).dot}`} />
                      <span className="truncate text-sm font-medium">{g.name}</span>
                    </span>
                    <span className="order-3 col-span-2 h-2 rounded-full bg-neutral-100 sm:order-none sm:col-span-1 dark:bg-neutral-800">
                      <span className="block h-2 rounded-full" style={{ width: `${pct}%`, background: "var(--series-done)" }} />
                    </span>
                    <span className="text-right text-sm">
                      <span className="font-semibold tabular-nums">{pct}%</span>
                      <span className="ml-1.5 text-xs text-neutral-500 tabular-nums">
                        {doneN}/{total} งาน
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
