import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import { CreateGroupButton } from "@/components/CreateGroupDialog";
import { RoleBadge } from "@/components/GroupRoles";
import { PageHeader } from "@/components/PageHeader";
import { prisma } from "@/lib/db";
import { avatarUrl, groupColor } from "@/lib/ui";

export default async function GroupsPage() {
  const candidates = await prisma.user.findMany({
    where: { role: "MEMBER" },
    orderBy: { name: "asc" },
    select: { id: true, name: true, avatarKey: true, studentId: true, memberships: { select: { group: { select: { name: true } } } } },
  });
  const groups = await prisma.group.findMany({
    orderBy: { name: "asc" },
    include: {
      memberships: { orderBy: [{ isAdmin: "desc" }, { user: { name: "asc" } }], include: { user: { select: { id: true, name: true, avatarKey: true } } } },
      _count: { select: { tasks: true } },
    },
  });

  return (
    <>
      <PageHeader title="กลุ่มวิจัย" subtitle={`${groups.length} กลุ่ม · เลือกกลุ่มเพื่อดูกระดานงานและสมาชิก`} 
        action={<CreateGroupButton candidates={candidates.map((c) => ({ id: c.id, name: c.name, avatarKey: c.avatarKey, studentId: c.studentId, groupNames: c.memberships.map((m) => m.group.name) }))} />} />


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
              {g.memberships.map(({ user: m, isAdmin }) => (
                <li key={m.id} className="flex items-center gap-2 text-sm"><Avatar name={m.name} src={avatarUrl(m.avatarKey)} size="sm" />{m.name}{isAdmin && <RoleBadge role="sub" />}</li>
              ))}
              {g.memberships.length === 0 && <li className="text-sm text-neutral-400">ยังไม่มีสมาชิก</li>}
            </ul>
          </Link>
        ))}
      </div>
    </>
  );
}
