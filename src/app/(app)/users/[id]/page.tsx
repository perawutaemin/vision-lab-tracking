import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/Avatar";
import { BackLink } from "@/components/BackLink";
import { GroupChip } from "@/components/GroupChip";
import { RoleBadge } from "@/components/GroupRoles";
import { MoveGroupButton } from "@/components/MoveGroupDialog";
import { RoleSelect } from "@/components/RoleSelect";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { STATUSES, avatarUrl, userRole } from "@/lib/ui";

export default async function UserPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [me, user, groups] = await Promise.all([
    requireAdmin(),
    prisma.user.findUnique({
      where: { id },
      include: {
        group: { include: { members: { select: { id: true, name: true, avatarKey: true }, orderBy: { name: "asc" } } } },
        tasks: { orderBy: { updatedAt: "desc" }, include: { group: true } },
      },
    }),
    prisma.group.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { members: true } } } }),
  ]);
  if (!user) notFound();

  const teammates = user.group?.members.filter((m) => m.id !== user.id) ?? [];
  const role = userRole(user);

  return (
    <>
      <BackLink href="/users" label="ผู้ใช้ทั้งหมด" />

      <section className="card mt-4 flex flex-wrap items-center gap-4 p-6">
        <Avatar name={user.name} src={avatarUrl(user.avatarKey)} size="lg" />
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold">{user.name}</h1>
          <p className="text-sm text-neutral-500">{user.email}{user.studentId && ` · รหัส ${user.studentId}`}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <RoleBadge role={role} />
            {role === "main" ? <span className="text-xs text-neutral-500">ดูแลทุกกลุ่ม</span> : <GroupChip group={user.group} />}
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <div>
            <p className="mb-1 text-xs text-neutral-500">บทบาท</p>
            <RoleSelect
              user={{ id: user.id, name: user.name, email: user.email, groupName: user.group?.name ?? null }}
              current={role}
              isSelf={user.id === me.id}
              showSelfHint
              className="w-44"
            />
          </div>
          {role !== "main" && (
            <MoveGroupButton
              person={{ id: user.id, name: user.name, avatarKey: user.avatarKey }}
              current={user.group ? { id: user.group.id, name: user.group.name, color: user.group.color } : null}
              groups={groups.map((g) => ({ id: g.id, name: g.name, color: g.color, memberCount: g._count.members }))}
            />
          )}
        </div>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_18rem]">
        <section>
          <h2 className="mb-3 font-medium">งานที่รับผิดชอบ ({user.tasks.length})</h2>
          <div className="space-y-4">
            {STATUSES.map((s) => {
              const items = user.tasks.filter((t) => t.status === s.key);
              if (!items.length) return null;
              return (
                <div key={s.key}>
                  <p className="mb-2 flex items-center gap-2 text-xs font-medium text-neutral-500">
                    <span className={`h-2 w-2 rounded-full ${s.dot}`} />{s.label} · {items.length}
                  </p>
                  <ul className="card divide-y divide-neutral-100 dark:divide-neutral-800">
                    {items.map((t) => (
                      <li key={t.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                        <span>{t.title}</span>
                        {t.group && <span className="shrink-0 text-xs text-neutral-500">{t.group.name}</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
            {user.tasks.length === 0 && <p className="text-sm text-neutral-400">ยังไม่มีงาน</p>}
          </div>
        </section>

        <aside>
          <h2 className="mb-3 font-medium">เพื่อนร่วมกลุ่ม</h2>
          <ul className="card space-y-1 p-2">
            {teammates.map((m) => (
              <li key={m.id}>
                <Link href={`/users/${m.id}`} className="flex items-center gap-2 rounded-lg px-2 py-2 text-sm hover:bg-neutral-50 dark:hover:bg-neutral-800/50">
                  <Avatar name={m.name} src={avatarUrl(m.avatarKey)} size="sm" />{m.name}
                </Link>
              </li>
            ))}
            {teammates.length === 0 && <li className="px-2 py-2 text-sm text-neutral-400">—</li>}
          </ul>
        </aside>
      </div>
    </>
  );
}
