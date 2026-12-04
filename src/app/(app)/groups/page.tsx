import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import { CreateGroupButton } from "@/components/CreateGroupDialog";
import { RoleBadge } from "@/components/GroupRoles";
import { PageHeader } from "@/components/PageHeader";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { canCreateGroup, isMainAdmin, visibleGroupsWhere } from "@/lib/permissions";
import { avatarUrl, groupBadge, groupColor } from "@/lib/ui";

const ROLE_ORDER: Record<string, number> = { LEAD: 0, DEPUTY: 1, MEMBER: 2 };

export default async function GroupsPage() {
  const me = await requireUser();
  const [groups, candidates] = await Promise.all([
    prisma.group.findMany({
      where: await visibleGroupsWhere(me),
      orderBy: { name: "asc" },
      include: {
        createdBy: { select: { id: true, name: true, avatarKey: true } },
        memberships: { include: { user: { select: { id: true, name: true, avatarKey: true } } } },
        _count: { select: { tasks: true } },
      },
    }),
    canCreateGroup(me)
      ? prisma.user.findMany({
          where: { role: { not: "ADMIN" }, NOT: { id: me.id } },
          orderBy: { name: "asc" },
          select: { id: true, name: true, avatarKey: true, studentId: true, memberships: { select: { group: { select: { name: true } } } } },
        })
      : Promise.resolve([]),
  ]);

  return (
    <>
      <PageHeader
        title={isMainAdmin(me) ? "กลุ่มวิจัย" : "กลุ่มของฉัน"}
        subtitle={`${groups.length} กลุ่ม · เลือกกลุ่มเพื่อดูกระดานงานและสมาชิก`}
        action={
          canCreateGroup(me) ? (
            <CreateGroupButton
              candidates={candidates.map((c) => ({ id: c.id, name: c.name, avatarKey: c.avatarKey, studentId: c.studentId, groupNames: c.memberships.map((m) => m.group.name) }))}
            />
          ) : undefined
        }
      />

      {groups.length === 0 ? (
        <div className="card px-6 py-16 text-center text-sm text-neutral-500">
          ยังไม่ได้อยู่ในกลุ่มไหน
          {canCreateGroup(me) ? " · สร้างกลุ่มใหม่ได้จากปุ่มด้านบน" : " · ให้หัวหน้าโปรเจ็คหรือผู้ดูแลหลักเพิ่มเข้ากลุ่ม"}
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {groups.map((g) => {
            const members = [...g.memberships].sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || a.user.name.localeCompare(b.user.name, "th"));
            // A ผู้ดูแลหลัก who created the group is its หัวหน้าโปรเจ็ค but isn't stored as a member.
            if (g.createdBy && !members.some((m) => m.user.id === g.createdBy!.id)) members.unshift({ user: g.createdBy, role: "LEAD" } as (typeof members)[number]);
            return (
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
                  {members.slice(0, 6).map(({ user: m, role }) => (
                    <li key={m.id} className="flex items-center gap-2 text-sm">
                      <Avatar name={m.name} src={avatarUrl(m.avatarKey)} size="sm" />
                      <span className="truncate">{m.name}</span>
                      {role !== "MEMBER" && <RoleBadge role={groupBadge(role)} />}
                    </li>
                  ))}
                  {members.length > 6 && <li className="text-xs text-neutral-500">และอีก {members.length - 6} คน</li>}
                  {members.length === 0 && <li className="text-sm text-neutral-400">ยังไม่มีสมาชิก</li>}
                </ul>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
