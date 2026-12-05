import Link from "next/link";
import { AlertCircle, ArrowUpRight, CalendarClock, CheckCircle2, ListTodo, Megaphone, Sparkles, UsersRound, Users } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isMainAdmin, visibleGroupIds } from "@/lib/permissions";
import { visibleAnnouncementsWhere } from "@/lib/announcements";
import { STATUSES, avatarUrl, groupColor, relativeTime } from "@/lib/ui";

const DAY = 24 * 60 * 60 * 1000;

function dueLabel(due: Date, today: Date) {
  const days = Math.round((due.getTime() - today.getTime()) / DAY);
  if (days < 0) return { text: `เลยกำหนด ${-days} วัน`, overdue: true };
  if (days === 0) return { text: "วันนี้", overdue: false };
  if (days === 1) return { text: "พรุ่งนี้", overdue: false };
  return { text: `อีก ${days} วัน`, overdue: false };
}

export default async function DashboardPage() {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const me = await requireUser();
  const admin = isMainAdmin(me);
  // ผู้ดูแลหลัก see the whole lab; everyone else sees only their own groups.
  const ids = await visibleGroupIds(me);
  const groupWhere = ids === "all" ? {} : { id: { in: ids } };
  const taskWhere = ids === "all" ? {} : { groupId: { in: ids } };

  const [memberCount, ungrouped, groups, byStatus, upcoming, recent, pinned] = await Promise.all([
    admin
      ? prisma.user.count({ where: { role: { not: "ADMIN" } } })
      : prisma.user.count({ where: { role: { not: "ADMIN" }, memberships: { some: { groupId: { in: ids as string[] } } } } }),
    admin ? prisma.user.count({ where: { role: { not: "ADMIN" }, memberships: { none: {} } } }) : Promise.resolve(0),
    prisma.group.findMany({
      where: groupWhere,
      orderBy: { name: "asc" },
      include: {
        memberships: { orderBy: [{ role: "asc" }, { user: { name: "asc" } }], select: { user: { select: { id: true, name: true, avatarKey: true } } } },
        tasks: { select: { status: true } },
      },
    }),
    prisma.task.groupBy({ by: ["status"], where: taskWhere, _count: true }),
    prisma.task.findMany({
      where: { ...taskWhere, status: { not: "DONE" }, dueDate: { not: null } },
      orderBy: { dueDate: "asc" },
      take: 6,
      include: { group: { select: { id: true, name: true, color: true } } },
    }),
    prisma.task.findMany({
      where: taskWhere,
      orderBy: { createdAt: "desc" },
      take: 6,
      include: {
        group: { select: { id: true, name: true, color: true } },
        createdBy: { select: { name: true, avatarKey: true } },
        _count: { select: { attachments: true } },
      },
    }),
    prisma.announcement.findMany({
      where: { AND: [await visibleAnnouncementsWhere(me), { pinned: true }] },
      orderBy: { createdAt: "desc" },
      take: 3,
      include: { group: { select: { name: true } }, author: { select: { name: true } } },
    }),
  ]);

  const count = (s: string) => byStatus.find((b) => b.status === s)?._count ?? 0;
  const total = byStatus.reduce((n, b) => n + b._count, 0);
  const done = count("DONE");
  const open = total - done;
  const completion = total ? Math.round((done / total) * 100) : 0;

  const kpis = [
    { label: admin ? "สมาชิก" : "เพื่อนในกลุ่ม", value: memberCount, icon: Users, href: admin ? "/users" : "/groups" },
    { label: admin ? "กลุ่มวิจัย" : "กลุ่มของฉัน", value: groups.length, icon: UsersRound, href: "/groups" },
    { label: "งานที่ยังไม่เสร็จ", value: open, icon: ListTodo, href: "/groups" },
    { label: "เสร็จแล้ว", value: `${completion}%`, sub: `${done} จาก ${total} งาน`, icon: CheckCircle2, href: "/groups" },
  ];

  return (
    <>
      <div className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
        <p className="mt-1 text-sm text-neutral-500">
          {now.toLocaleDateString("th-TH", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
        </p>
      </div>

      {/* Pinned announcements */}
      {pinned.length > 0 && (
        <div className="mb-6 space-y-2">
          {pinned.map((a) => (
            <Link
              key={a.id}
              href={`/announcements#${a.id}`}
              className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 transition hover:bg-amber-100/70 dark:border-amber-500/30 dark:bg-amber-500/10 dark:hover:bg-amber-500/15"
            >
              <Megaphone size={18} className="mt-0.5 shrink-0 text-amber-700 dark:text-amber-300" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-amber-950 dark:text-amber-100">{a.title}</p>
                <p className="truncate text-xs text-amber-800/80 dark:text-amber-200/80">
                  {[a.group ? a.group.name : "ทั้งแล็บ", a.author?.name, a.content.replace(/\s+/g, " ").trim()].filter(Boolean).join(" · ")}
                </p>
              </div>
              <ArrowUpRight size={16} className="mt-0.5 shrink-0 text-amber-700/70 dark:text-amber-300/70" />
            </Link>
          ))}
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map(({ label, value, sub, icon: Icon, href }) => (
          <Link key={label} href={href} className="card group p-5 transition hover:border-neutral-300 hover:shadow-sm dark:hover:border-neutral-700">
            <div className="flex items-center justify-between text-sm text-neutral-500">
              {label}
              <Icon size={18} className="text-neutral-400 transition group-hover:text-brand-blue" />
            </div>
            <p className="mt-2 text-3xl font-semibold tabular-nums tracking-tight">{value}</p>
            {sub && <p className="mt-0.5 text-xs text-neutral-500">{sub}</p>}
          </Link>
        ))}
      </div>

      {ungrouped > 0 && (
        <Link
          href="/users?group=none"
          className="mt-3 flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3 text-sm text-amber-900 transition hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
        >
          <AlertCircle size={16} className="shrink-0" />
          มีสมาชิก {ungrouped} คนที่ยังไม่มีกลุ่ม
          <ArrowUpRight size={15} className="ml-auto" />
        </Link>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        {/* Group progress */}
        <section className="card p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-semibold">ความคืบหน้าแต่ละกลุ่ม</h2>
            <Link href="/groups" className="text-sm text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100">ดูทั้งหมด</Link>
          </div>
          {groups.length === 0 ? (
            <p className="py-8 text-center text-sm text-neutral-400">ยังไม่มีกลุ่ม</p>
          ) : (
            <ul className="space-y-1">
              {groups.map((g) => {
                const gDone = g.tasks.filter((t) => t.status === "DONE").length;
                const gTotal = g.tasks.length;
                const pct = gTotal ? Math.round((gDone / gTotal) * 100) : 0;
                const c = groupColor(g.color);
                return (
                  <li key={g.id}>
                    <Link href={`/groups/${g.id}`} className="-mx-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 rounded-xl px-2 py-3 transition hover:bg-neutral-50 sm:grid-cols-[12rem_minmax(0,1fr)_auto] dark:hover:bg-neutral-800/50">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${c.dot}`} />
                        <span className="truncate text-sm font-medium">{g.name}</span>
                      </div>
                      <div className="order-3 col-span-2 sm:order-none sm:col-span-1" title={`${g.name}: เสร็จ ${gDone} จาก ${gTotal} งาน (${pct}%)`}>
                        <div className="h-2 rounded-full bg-neutral-100 dark:bg-neutral-800">
                          <div className={`h-2 rounded-full ${c.dot}`} style={{ width: `${Math.max(pct, gTotal ? 2 : 0)}%` }} />
                        </div>
                        <p className="mt-1 text-xs text-neutral-500">
                          เสร็จ {gDone}/{gTotal} · {STATUSES.filter((s) => s.key !== "DONE").map((s) => `${s.label} ${g.tasks.filter((t) => t.status === s.key).length}`).join(" · ")}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="hidden -space-x-2 md:flex">
                          {g.memberships.slice(0, 4).map(({ user: m }) => (
                            <span key={m.id} className="rounded-full ring-2 ring-white dark:ring-neutral-900">
                              <Avatar name={m.name} src={avatarUrl(m.avatarKey)} size="sm" />
                            </span>
                          ))}
                        </div>
                        <span className="w-10 text-right text-sm font-semibold tabular-nums">{pct}%</span>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Status breakdown */}
        <section className="card p-5">
          <h2 className="mb-4 font-semibold">สถานะงานทั้งหมด</h2>
          <ul className="space-y-3">
            {STATUSES.map((s) => {
              const n = count(s.key);
              const pct = total ? Math.round((n / total) * 100) : 0;
              return (
                <li key={s.key} title={`${s.label}: ${n} งาน (${pct}%)`}>
                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2">
                      <span className={`h-2 w-2 rounded-full ${s.dot}`} />
                      {s.label}
                    </span>
                    <span className="tabular-nums">
                      <span className="font-semibold">{n}</span>
                      <span className="ml-1.5 text-xs text-neutral-500">{pct}%</span>
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 rounded-full bg-neutral-100 dark:bg-neutral-800">
                    <div className="h-1.5 rounded-full bg-neutral-400 dark:bg-neutral-500" style={{ width: `${pct}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="mt-4 border-t border-neutral-100 pt-3 text-xs text-neutral-500 dark:border-neutral-800">รวม {total} งาน</p>
        </section>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {/* Upcoming deadlines */}
        <section className="card p-5">
          <h2 className="mb-3 flex items-center gap-2 font-semibold">
            <CalendarClock size={18} className="text-neutral-400" />
            ใกล้กำหนดส่ง
          </h2>
          {upcoming.length === 0 ? (
            <p className="py-8 text-center text-sm text-neutral-400">ยังไม่มีงานที่ตั้งกำหนดส่ง</p>
          ) : (
            <ul className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {upcoming.map((t) => {
                const due = dueLabel(t.dueDate!, today);
                return (
                  <li key={t.id}>
                    <Link href={t.group ? `/groups/${t.group.id}` : "/groups"} className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-2.5 transition hover:bg-neutral-50 dark:hover:bg-neutral-800/50">
                      <span className={`h-2 w-2 shrink-0 rounded-full ${t.group ? groupColor(t.group.color).dot : "bg-neutral-300"}`} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm">{t.title}</p>
                        <p className="truncate text-xs text-neutral-500">
                          {t.group?.name ?? "ไม่มีกลุ่ม"} · {t.dueDate!.toLocaleDateString("th-TH", { day: "numeric", month: "short" })}
                        </p>
                      </div>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${
                          due.overdue ? "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300" : "bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300"
                        }`}
                      >
                        {due.overdue && <AlertCircle size={12} />}
                        {due.text}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Recent cards */}
        <section className="card p-5">
          <h2 className="mb-3 flex items-center gap-2 font-semibold">
            <Sparkles size={18} className="text-neutral-400" />
            การ์ดล่าสุด
          </h2>
          {recent.length === 0 ? (
            <p className="py-8 text-center text-sm text-neutral-400">ยังไม่มีการ์ด</p>
          ) : (
            <ul className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {recent.map((t) => {
                const status = STATUSES.find((s) => s.key === t.status);
                return (
                  <li key={t.id}>
                    <Link href={t.group ? `/groups/${t.group.id}` : "/groups"} className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-2.5 transition hover:bg-neutral-50 dark:hover:bg-neutral-800/50">
                      {t.createdBy ? <Avatar name={t.createdBy.name} src={avatarUrl(t.createdBy.avatarKey)} /> : <span className="h-8 w-8 shrink-0 rounded-full bg-neutral-200 dark:bg-neutral-700" />}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm">{t.title}</p>
                        <p className="truncate text-xs text-neutral-500">
                          {t.createdBy?.name ?? "ไม่ทราบ"} · {relativeTime(t.createdAt, now)}
                          {t.group && ` · ${t.group.name}`}
                        </p>
                      </div>
                      {status && (
                        <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-neutral-500">
                          <span className={`h-1.5 w-1.5 rounded-full ${status.dot}`} />
                          {status.label}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
