import Link from "next/link";
import { ArrowUpRight, UsersRound } from "lucide-react";
import { KanbanBoard } from "@/components/KanbanBoard";
import { PageHeader } from "@/components/PageHeader";
import { prisma } from "@/lib/db";
import { getBoardData } from "@/lib/queries";
import { groupColor } from "@/lib/ui";

const NO_GROUP = "none";

export default async function BoardPage({ searchParams }: { searchParams: Promise<{ group?: string }> }) {
  const { group: requested } = await searchParams;

  const [groups, ungrouped] = await Promise.all([
    prisma.group.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        color: true,
        _count: { select: { tasks: { where: { status: { not: "DONE" } } }, members: true } },
      },
    }),
    prisma.task.count({ where: { groupId: null } }),
  ]);

  if (groups.length === 0 && ungrouped === 0) {
    return (
      <>
        <PageHeader title="กระดานงาน" />
        <div className="card flex flex-col items-center px-6 py-16 text-center">
          <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-neutral-100 text-neutral-500 dark:bg-neutral-800">
            <UsersRound size={22} />
          </span>
          <p className="font-medium">ยังไม่มีกลุ่ม</p>
          <p className="mt-1 text-sm text-neutral-500">สร้างกลุ่มก่อน แล้วแต่ละกลุ่มจะมีกระดานงานของตัวเอง</p>
          <Link href="/groups" className="btn mt-5">ไปสร้างกลุ่ม</Link>
        </div>
      </>
    );
  }

  const validIds = new Set<string>([...groups.map((g) => g.id), ...(ungrouped > 0 ? [NO_GROUP] : [])]);
  const selected = requested && validIds.has(requested) ? requested : (groups[0]?.id ?? NO_GROUP);
  const current = groups.find((g) => g.id === selected);
  const board = await getBoardData({ groupId: selected === NO_GROUP ? null : selected });

  const tab = (active: boolean) =>
    `flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-sm transition ${
      active
        ? "bg-white font-medium text-neutral-900 shadow-sm ring-1 ring-neutral-200 dark:bg-neutral-800 dark:text-white dark:ring-neutral-700"
        : "text-neutral-600 hover:bg-neutral-200/60 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800/70 dark:hover:text-neutral-100"
    }`;

  return (
    <>
      <PageHeader
        title="กระดานงาน"
        subtitle="เลือกกลุ่มเพื่อดูงานของกลุ่มนั้น · ลากการ์ดเพื่อย้ายสถานะ คลิกเพื่อแก้ไข"
      />

      <nav aria-label="เลือกกลุ่ม" className="-mx-4 mb-6 overflow-x-auto px-4 md:mx-0 md:px-0">
        <div className="inline-flex gap-1 rounded-full bg-neutral-100 p-1 dark:bg-neutral-800/50">
          {groups.map((g) => (
            <Link key={g.id} href={`/board?group=${g.id}`} aria-current={g.id === selected ? "page" : undefined} className={tab(g.id === selected)}>
              <span className={`h-2 w-2 rounded-full ${groupColor(g.color).dot}`} />
              {g.name}
              {g._count.tasks > 0 && <span className="text-xs tabular-nums text-neutral-400">{g._count.tasks}</span>}
            </Link>
          ))}
          {ungrouped > 0 && (
            <Link href={`/board?group=${NO_GROUP}`} aria-current={selected === NO_GROUP ? "page" : undefined} className={tab(selected === NO_GROUP)}>
              <span className="h-2 w-2 rounded-full bg-neutral-300" />
              ไม่มีกลุ่ม
              <span className="text-xs tabular-nums text-neutral-400">{ungrouped}</span>
            </Link>
          )}
        </div>
      </nav>

      {current && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className={`h-3 w-3 rounded-full ${groupColor(current.color).dot}`} />
            <h2 className="text-lg font-semibold">{current.name}</h2>
            <span className="text-sm text-neutral-500">· สมาชิก {current._count.members} คน</span>
          </div>
          <Link href={`/groups/${current.id}`} className="inline-flex items-center gap-1 text-sm text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100">
            ดูหน้ากลุ่ม <ArrowUpRight size={15} />
          </Link>
        </div>
      )}

      <KanbanBoard key={selected} {...board} groupId={selected === NO_GROUP ? undefined : selected} />
    </>
  );
}
