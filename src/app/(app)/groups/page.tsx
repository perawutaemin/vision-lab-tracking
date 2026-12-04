import Link from "next/link";
import { createGroup } from "@/app/actions";
import { Avatar } from "@/components/Avatar";
import { PageHeader } from "@/components/PageHeader";
import { Select } from "@/components/Select";
import { prisma } from "@/lib/db";
import { GROUP_COLORS, groupColor } from "@/lib/ui";

export default async function GroupsPage({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const { new: isNew } = await searchParams;
  const groups = await prisma.group.findMany({
    orderBy: { name: "asc" },
    include: { members: { select: { id: true, name: true }, orderBy: { name: "asc" } }, _count: { select: { tasks: true } } },
  });

  return (
    <>
      <PageHeader title="กลุ่มวิจัย" subtitle={`${groups.length} กลุ่ม · เลือกกลุ่มเพื่อดูกระดานงานและสมาชิก`} />

      <details open={!!isNew} className="card mb-6 p-4 [&_summary::-webkit-details-marker]:hidden">
        <summary className="cursor-pointer list-none text-sm font-medium">＋ สร้างกลุ่มใหม่</summary>
        <form action={createGroup} className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto_auto]">
          <input name="name" required autoFocus={!!isNew} placeholder="ชื่อกลุ่ม" className="input" />
          <input name="description" placeholder="คำอธิบาย (ไม่บังคับ)" className="input" />
          <Select
            name="color"
            defaultValue="blue"
            aria-label="สีของกลุ่ม"
            className="sm:w-40"
            options={Object.entries(GROUP_COLORS).map(([k, v]) => ({ value: k, label: v.label, dot: v.dot }))}
          />
          <button className="btn">สร้าง</button>
        </form>
      </details>

      <div className="grid gap-3 md:grid-cols-2">
        {groups.map((g) => (
          <Link key={g.id} href={`/groups/${g.id}`} className="card p-5 transition hover:border-neutral-300 dark:hover:border-neutral-700">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className={`h-2.5 w-2.5 rounded-full ${groupColor(g.color).dot}`} />
                  <h2 className="font-medium">{g.name}</h2>
                </div>
                {g.description && <p className="mt-1 text-sm text-neutral-500">{g.description}</p>}
              </div>
              <span className="shrink-0 text-xs text-neutral-500">{g._count.tasks} งาน</span>
            </div>
            <ul className="mt-4 space-y-2">
              {g.members.map((m) => (
                <li key={m.id} className="flex items-center gap-2 text-sm"><Avatar name={m.name} size="sm" />{m.name}</li>
              ))}
              {g.members.length === 0 && <li className="text-sm text-neutral-400">ยังไม่มีสมาชิก</li>}
            </ul>
          </Link>
        ))}
      </div>
    </>
  );
}
