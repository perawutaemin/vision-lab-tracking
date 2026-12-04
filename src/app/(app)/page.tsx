import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import { PageHeader } from "@/components/PageHeader";
import { prisma } from "@/lib/db";
import { STATUSES, groupColor } from "@/lib/ui";

export default async function DashboardPage() {
  const [memberCount, groups, byStatus, unassigned] = await Promise.all([
    prisma.user.count({ where: { role: "MEMBER" } }),
    prisma.group.findMany({
      orderBy: { name: "asc" },
      include: { members: { select: { id: true, name: true } }, tasks: { select: { status: true } } },
    }),
    prisma.task.groupBy({ by: ["status"], _count: true }),
    prisma.user.count({ where: { role: "MEMBER", groupId: null } }),
  ]);
  const count = (s: string) => byStatus.find((b) => b.status === s)?._count ?? 0;

  const stats = [
    { label: "สมาชิก", value: memberCount, href: "/users" },
    { label: "กลุ่มวิจัย", value: groups.length, href: "/groups" },
    { label: "งานที่กำลังทำ", value: count("DOING"), href: "/groups" },
    { label: "งานเสร็จแล้ว", value: count("DONE"), href: "/groups" },
  ];

  return (
    <>
      <PageHeader title="สวัสดีครับอาจารย์ 👋" subtitle="ภาพรวมของแล็บวันนี้" />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className="card p-5 transition hover:border-neutral-300 dark:hover:border-neutral-700">
            <p className="text-sm text-neutral-500">{s.label}</p>
            <p className="mt-1 text-3xl font-semibold tabular-nums">{s.value}</p>
          </Link>
        ))}
      </div>

      {unassigned > 0 && (
        <Link href="/users?group=none" className="mt-3 block rounded-2xl bg-amber-50 px-5 py-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
          มีสมาชิก {unassigned} คนที่ยังไม่มีกลุ่ม →
        </Link>
      )}

      <h2 className="mb-3 mt-10 text-lg font-semibold">กลุ่มวิจัย</h2>
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {groups.map((g) => {
          const done = g.tasks.filter((t) => t.status === "DONE").length;
          const pct = g.tasks.length ? Math.round((done / g.tasks.length) * 100) : 0;
          return (
            <Link key={g.id} href={`/groups/${g.id}`} className="card p-5 transition hover:border-neutral-300 dark:hover:border-neutral-700">
              <div className="flex items-center gap-2">
                <span className={`h-2.5 w-2.5 rounded-full ${groupColor(g.color).dot}`} />
                <h3 className="font-medium">{g.name}</h3>
              </div>
              <div className="mt-4 flex -space-x-2">
                {g.members.slice(0, 6).map((m) => (
                  <span key={m.id} className="rounded-full ring-2 ring-white dark:ring-neutral-900"><Avatar name={m.name} /></span>
                ))}
                {g.members.length === 0 && <span className="text-sm text-neutral-400">ยังไม่มีสมาชิก</span>}
              </div>
              <div className="mt-4">
                <div className="flex justify-between text-xs text-neutral-500">
                  <span>{STATUSES.map((s) => `${s.label} ${g.tasks.filter((t) => t.status === s.key).length}`).join(" · ")}</span>
                  <span>{pct}%</span>
                </div>
                <div className="mt-1.5 h-1.5 rounded-full bg-neutral-100 dark:bg-neutral-800">
                  <div className={`h-1.5 rounded-full ${groupColor(g.color).dot}`} style={{ width: `${pct}%` }} />
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </>
  );
}
