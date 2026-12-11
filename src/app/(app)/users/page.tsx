import { UsersRound } from "lucide-react";
import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { AddUserButton } from "@/components/AddUserButton";
import { DeleteUserButton } from "@/components/DeleteUserButton";
import { EditUserButton } from "@/components/EditUserButton";
import { PasswordButton } from "@/components/PasswordButton";
import { Avatar } from "@/components/Avatar";
import { PageHeader } from "@/components/PageHeader";
import { Select } from "@/components/Select";
import { avatarUrl, groupColor, userRole } from "@/lib/ui";
import { RoleSelect } from "@/components/RoleSelect";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ q?: string; group?: string }> }) {
  const { q = "", group = "" } = await searchParams;
  const me = await requireAdmin();

  const where: Prisma.UserWhereInput = {};
  if (q) where.OR = [{ name: { contains: q } }, { username: { contains: q } }, { studentId: { contains: q } }];
  if (group === "none") Object.assign(where, { role: "MEMBER", memberships: { none: {} } });
  else if (group) where.memberships = { some: { groupId: group } };

  const [users, groups] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: [{ role: "asc" }, { name: "asc" }],
      include: {
        memberships: { orderBy: { group: { name: "asc" } }, include: { group: { select: { id: true, name: true, color: true } } } },
        _count: { select: { tasks: true } },
      },
    }),
    prisma.group.findMany({ orderBy: { name: "asc" } }),
  ]);
  // Your own account first, then the usual role/name order.
  users.sort((a, b) => Number(b.id === me.id) - Number(a.id === me.id));

  return (
    <>
      <PageHeader title="ผู้ใช้" subtitle={`${users.length} คน`} action={<AddUserButton />} />

      <div className="mb-4 flex flex-wrap gap-2">
        <form className="flex flex-1 flex-wrap gap-2">
          <input name="q" defaultValue={q} placeholder="ค้นหาชื่อ Username หรือรหัสนิสิต…" className="input h-10 min-w-48 flex-1 rounded-full px-4" />
          <Select
            name="group"
            defaultValue={group}
            submitOnChange
            size="lg"
            aria-label="กรองตามกลุ่ม"
            className="w-52"
            options={[
              { value: "", label: "ทุกกลุ่ม" },
              { value: "none", label: "ยังไม่มีกลุ่ม", dot: "bg-neutral-300" },
              ...groups.map((g) => ({ value: g.id, label: g.name, dot: groupColor(g.color).dot })),
            ]}
          />
          <button className="btn-ghost h-10">ค้นหา</button>
        </form>
      </div>


      <div className="card divide-y divide-neutral-100 overflow-hidden dark:divide-neutral-800">
        {users.map((u) => (
          <div key={u.id} className="flex items-center gap-3 px-4 py-3 hover:bg-neutral-50 dark:hover:bg-neutral-800/40">
            <Link href={`/users/${u.id}`} className="flex min-w-0 flex-1 items-center gap-3">
              <Avatar name={u.name} src={avatarUrl(u.avatarKey)} />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {u.name}
                  {u.id === me.id && <span className="ml-1.5 rounded-full bg-brand-blue/10 px-1.5 py-0.5 text-[11px] font-medium text-brand-blue">คุณ</span>}
                </p>
                <p className="truncate text-xs text-neutral-500">{u.username}{u.studentId && ` · ${u.studentId}`}</p>
              </div>
            </Link>
            <EditUserButton compact user={{ id: u.id, name: u.name, username: u.username, studentId: u.studentId }} />
            <PasswordButton compact user={{ id: u.id, name: u.name, username: u.username }} hasPassword={!!u.passwordHash} />
            <RoleSelect
              user={{ id: u.id, name: u.name }}
              current={userRole(u)}
              isSelf={u.id === me.id}
              className="w-36 shrink-0"
            />
            {u.id !== me.id && <DeleteUserButton compact user={{ id: u.id, name: u.name, username: u.username }} />}
          </div>
        ))}
        {users.length === 0 && <p className="px-4 py-10 text-center text-sm text-neutral-400">ไม่พบผู้ใช้</p>}
      </div>
    </>
  );
}
