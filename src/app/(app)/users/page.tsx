import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { createUser } from "@/app/actions";
import { Avatar } from "@/components/Avatar";
import { GroupChip } from "@/components/GroupChip";
import { PageHeader } from "@/components/PageHeader";
import { prisma } from "@/lib/db";

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ q?: string; group?: string }> }) {
  const { q = "", group = "" } = await searchParams;

  const where: Prisma.UserWhereInput = { role: "MEMBER" };
  if (q) where.OR = [{ name: { contains: q } }, { email: { contains: q } }, { studentId: { contains: q } }];
  if (group === "none") where.groupId = null;
  else if (group) where.groupId = group;

  const [users, groups] = await Promise.all([
    prisma.user.findMany({ where, orderBy: { name: "asc" }, include: { group: true, _count: { select: { tasks: true } } } }),
    prisma.group.findMany({ orderBy: { name: "asc" } }),
  ]);

  return (
    <>
      <PageHeader title="ผู้ใช้" subtitle={`${users.length} คน`} />

      <div className="mb-4 flex flex-wrap gap-2">
        <form className="flex flex-1 flex-wrap gap-2">
          <input name="q" defaultValue={q} placeholder="ค้นหาชื่อ อีเมล หรือรหัสนิสิต…" className="input h-10 min-w-48 flex-1 rounded-full px-4" />
          <select name="group" defaultValue={group} className="input h-10 w-auto rounded-full px-4">
            <option value="">ทุกกลุ่ม</option>
            <option value="none">ยังไม่มีกลุ่ม</option>
            {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
          <button className="btn-ghost h-10">ค้นหา</button>
        </form>
      </div>

      <details className="card mb-6 p-4 [&_summary::-webkit-details-marker]:hidden">
        <summary className="cursor-pointer list-none text-sm font-medium">＋ เพิ่มผู้ใช้</summary>
        <form action={createUser} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_10rem_12rem_auto]">
          <input name="name" required placeholder="ชื่อ-นามสกุล" className="input" />
          <input name="email" type="email" required placeholder="อีเมล" className="input" />
          <input name="studentId" placeholder="รหัสนิสิต" className="input" />
          <select name="groupId" className="input" defaultValue="">
            <option value="">— ไม่ระบุกลุ่ม —</option>
            {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
          <button className="btn">เพิ่ม</button>
        </form>
      </details>

      <div className="card divide-y divide-neutral-100 overflow-hidden dark:divide-neutral-800">
        {users.map((u) => (
          <div key={u.id} className="flex items-center gap-3 px-4 py-3 hover:bg-neutral-50 dark:hover:bg-neutral-800/40">
            <Link href={`/users/${u.id}`} className="flex min-w-0 flex-1 items-center gap-3">
              <Avatar name={u.name} />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{u.name}</p>
                <p className="truncate text-xs text-neutral-500">{u.email}{u.studentId && ` · ${u.studentId}`}</p>
              </div>
            </Link>
            <span className="hidden text-xs text-neutral-500 sm:block">{u._count.tasks} งาน</span>
            <GroupChip group={u.group} />
          </div>
        ))}
        {users.length === 0 && <p className="px-4 py-10 text-center text-sm text-neutral-400">ไม่พบผู้ใช้</p>}
      </div>
    </>
  );
}
