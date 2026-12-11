import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/Avatar";
import { BackLink } from "@/components/BackLink";
import { GroupRoleSelect, RoleBadge } from "@/components/GroupRoles";
import { DeleteUserButton } from "@/components/DeleteUserButton";
import { EditUserButton } from "@/components/EditUserButton";
import { PasswordButton } from "@/components/PasswordButton";
import { JoinGroupControl, RemoveFromGroupButton } from "@/components/Membership";
import { RoleSelect } from "@/components/RoleSelect";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { STATUSES, avatarUrl, groupColor, systemBadge, userRole, type GroupRoleKey } from "@/lib/ui";

export default async function UserPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [me, user, allGroups] = await Promise.all([
    requireAdmin(),
    prisma.user.findUnique({
      where: { id },
      include: {
        memberships: {
          orderBy: { group: { name: "asc" } },
          include: {
            group: {
              include: {
                memberships: { include: { user: { select: { id: true, name: true, avatarKey: true } } } },
              },
            },
          },
        },
        createdTasks: { orderBy: { updatedAt: "desc" }, include: { group: { select: { name: true } } } },
      },
    }),
    prisma.group.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { memberships: true } } } }),
  ]);
  if (!user) notFound();

  const role = userRole(user);
  const joined = new Set(user.memberships.map((m) => m.groupId));
  const joinable = allGroups.filter((g) => !joined.has(g.id)).map((g) => ({ id: g.id, name: g.name, color: g.color, memberCount: g._count.memberships }));

  // Everyone who shares at least one group, once each.
  const teammates = new Map<string, { id: string; name: string; avatarKey: string | null; groups: string[] }>();
  for (const m of user.memberships) {
    for (const other of m.group.memberships) {
      if (other.user.id === user.id) continue;
      const t = teammates.get(other.user.id) ?? { ...other.user, groups: [] };
      t.groups.push(m.group.name);
      teammates.set(other.user.id, t);
    }
  }

  return (
    <>
      <BackLink href="/users" label="ผู้ใช้ทั้งหมด" />

      <section className="card mt-4 flex flex-wrap items-center gap-4 p-6">
        <Avatar name={user.name} src={avatarUrl(user.avatarKey)} size="lg" />
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold">{user.name}</h1>
          <p className="text-sm text-neutral-500">
            {user.username}
            {user.studentId && ` · รหัส ${user.studentId}`}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <RoleBadge role={systemBadge(role)} />
            <span className="text-xs text-neutral-500">{role === "main" ? "อยู่ทุกกลุ่มอัตโนมัติ" : `อยู่ ${user.memberships.length} กลุ่ม`}</span>
            {!user.passwordHash && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">ยังไม่มีรหัสผ่าน · เข้าระบบไม่ได้</span>}
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <EditUserButton user={{ id: user.id, name: user.name, username: user.username, studentId: user.studentId }} />
          {user.id !== me.id && <DeleteUserButton user={{ id: user.id, name: user.name, username: user.username }} redirectTo="/users" />}
          <PasswordButton user={{ id: user.id, name: user.name, username: user.username }} hasPassword={!!user.passwordHash} />
          <div>
          <p className="mb-1 text-xs text-neutral-500">บทบาท</p>
          <RoleSelect
            user={{ id: user.id, name: user.name }}
            current={role}
            isSelf={user.id === me.id}
            showSelfHint
            className="w-44"
          />
          </div>
        </div>
      </section>

      {role !== "main" && (
        <section className="card mt-6 p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-medium">กลุ่มที่อยู่ ({user.memberships.length})</h2>
            <JoinGroupControl userId={user.id} groups={joinable} />
          </div>
          {user.memberships.length === 0 ? (
            <p className="py-6 text-center text-sm text-neutral-400">ยังไม่ได้อยู่กลุ่มไหน เพิ่มเข้ากลุ่มได้จากด้านบน</p>
          ) : (
            <ul className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {user.memberships.map((m) => {
                const c = groupColor(m.group.color);
                return (
                  <li key={m.groupId} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
                    <Link href={`/groups/${m.groupId}`} className="flex min-w-0 flex-1 items-center gap-2.5 hover:opacity-80">
                      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${c.dot}`} />
                      <span className="truncate text-sm font-medium">{m.group.name}</span>
                    </Link>
                    <GroupRoleSelect userId={user.id} groupId={m.groupId} current={m.role as GroupRoleKey} canEdit />
                    <RemoveFromGroupButton
                      person={{ id: user.id, name: user.name, avatarKey: user.avatarKey }}
                      group={{ id: m.group.id, name: m.group.name, color: m.group.color }}
                      isAdmin={m.role !== "MEMBER"}
                      otherGroups={user.memberships.length - 1}
                      label="ออกจากกลุ่ม"
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_18rem]">
        <section>
          <h2 className="mb-3 font-medium">การ์ดที่สร้าง ({user.createdTasks.length})</h2>
          <div className="space-y-4">
            {STATUSES.map((s) => {
              const items = user.createdTasks.filter((t) => t.status === s.key);
              if (!items.length) return null;
              return (
                <div key={s.key}>
                  <p className="mb-2 flex items-center gap-2 text-xs font-medium text-neutral-500">
                    <span className={`h-2 w-2 rounded-full ${s.dot}`} />
                    {s.label} · {items.length}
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
            {user.createdTasks.length === 0 && <p className="text-sm text-neutral-400">ยังไม่ได้สร้างการ์ด</p>}
          </div>
        </section>

        {role !== "main" && (
          <aside>
            <h2 className="mb-3 font-medium">เพื่อนร่วมกลุ่ม</h2>
            <ul className="card space-y-1 p-2">
              {[...teammates.values()].map((m) => (
                <li key={m.id}>
                  <Link href={`/users/${m.id}`} className="flex items-center gap-2 rounded-lg px-2 py-2 text-sm hover:bg-neutral-50 dark:hover:bg-neutral-800/50">
                    <Avatar name={m.name} src={avatarUrl(m.avatarKey)} size="sm" />
                    <span className="min-w-0 flex-1 truncate">{m.name}</span>
                    <span className="max-w-[45%] truncate text-xs text-neutral-400" title={m.groups.join(", ")}>
                      {m.groups.join(", ")}
                    </span>
                  </Link>
                </li>
              ))}
              {teammates.size === 0 && <li className="px-2 py-2 text-sm text-neutral-400">—</li>}
            </ul>
          </aside>
        )}
      </div>
    </>
  );
}
