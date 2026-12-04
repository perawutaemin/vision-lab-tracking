import Link from "next/link";
import { notFound } from "next/navigation";
import { SquareKanban, Users } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { BackLink } from "@/components/BackLink";
import { DeleteGroupButton } from "@/components/DeleteGroupButton";
import { GroupAdminToggle, RoleBadge } from "@/components/GroupRoles";
import { KanbanBoard } from "@/components/KanbanBoard";
import { AddMemberControl, RemoveFromGroupButton } from "@/components/Membership";
import { prisma } from "@/lib/db";
import { getBoardData } from "@/lib/queries";
import { avatarUrl, groupColor } from "@/lib/ui";

export default async function GroupPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { id } = await params;
  const { tab } = await searchParams;
  const view = tab === "members" ? "members" : "board";

  const group = await prisma.group.findUnique({
    where: { id },
    include: {
      memberships: {
        orderBy: [{ isAdmin: "desc" }, { user: { name: "asc" } }],
        include: { user: { include: { _count: { select: { tasks: true, memberships: true } } } } },
      },
    },
  });
  if (!group) notFound();
  const members = group.memberships.map((m) => ({ ...m.user, isGroupAdmin: m.isAdmin, otherGroups: m.user._count.memberships - 1 }));

  const [board, available, mainAdmins] = await Promise.all([
    getBoardData({ groupId: id }),
    prisma.user.findMany({
      where: { role: "MEMBER", memberships: { none: { groupId: id } } },
      orderBy: { name: "asc" },
      select: { id: true, name: true, avatarKey: true, memberships: { select: { group: { select: { name: true } } } } },
    }),
    // The professor (system admin) is the main admin of every group.
    prisma.user.findMany({ where: { role: "ADMIN" }, orderBy: { createdAt: "asc" }, select: { id: true, name: true, avatarKey: true, username: true } }),
  ]);
  const subAdmins = members.filter((m) => m.isGroupAdmin);
  const openTasks = board.tasks.filter((t) => t.status !== "DONE").length;
  const done = board.tasks.length - openTasks;
  const pct = board.tasks.length ? Math.round((done / board.tasks.length) * 100) : 0;
  const color = groupColor(group.color);

  const tabClass = (active: boolean) =>
    `relative flex h-11 items-center gap-2 px-1 text-sm transition ${
      active
        ? "font-medium text-neutral-900 after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:rounded-full after:bg-brand-blue dark:text-white"
        : "text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100"
    }`;

  return (
    <>
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BackLink href="/groups" label="กลุ่มวิจัยทั้งหมด" />
        <DeleteGroupButton groupId={id} groupName={group.name} taskCount={board.tasks.length} memberCount={members.length} />
      </div>

      <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <span className={`h-3 w-3 shrink-0 rounded-full ${color.dot}`} />
            <h1 className="truncate text-2xl font-semibold tracking-tight">{group.name}</h1>
          </div>
          {group.description && <p className="mt-1 text-sm text-neutral-500">{group.description}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            {mainAdmins.map((a) => (
              <span key={a.id} className="inline-flex items-center gap-1.5">
                <Avatar name={a.name} src={avatarUrl(a.avatarKey)} size="sm" />
                <span className="font-medium">{a.name}</span>
                <RoleBadge role="main" />
              </span>
            ))}
            {subAdmins.map((m) => (
              <Link key={m.id} href={`/users/${m.id}`} className="inline-flex items-center gap-1.5 hover:opacity-80">
                <Avatar name={m.name} src={avatarUrl(m.avatarKey)} size="sm" />
                <span className="font-medium">{m.name}</span>
                <RoleBadge role="sub" />
              </Link>
            ))}
            {subAdmins.length === 0 && (
              <Link href={`/groups/${id}?tab=members`} className="text-xs text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200">
                ยังไม่มีผู้ดูแลย่อย · เลือกได้ในแท็บสมาชิก
              </Link>
            )}
          </div>
        </div>

        <div className="flex items-center gap-5">
          <Link href={`/groups/${id}?tab=members`} className="flex -space-x-2" title="ดูสมาชิก">
            {members.slice(0, 5).map((m) => (
              <span key={m.id} className="rounded-full ring-2 ring-white dark:ring-neutral-900">
                <Avatar name={m.name} src={avatarUrl(m.avatarKey)} />
              </span>
            ))}
          </Link>
          <div className="w-40">
            <div className="flex justify-between text-xs text-neutral-500">
              <span>เสร็จแล้ว {done}/{board.tasks.length}</span>
              <span className="tabular-nums">{pct}%</span>
            </div>
            <div className="mt-1.5 h-1.5 rounded-full bg-neutral-100 dark:bg-neutral-800">
              <div className={`h-1.5 rounded-full ${color.dot}`} style={{ width: `${pct}%` }} />
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <nav aria-label="มุมมองกลุ่ม" className="mb-6 mt-4 flex gap-6 border-b border-neutral-200 dark:border-neutral-800">
        <Link href={`/groups/${id}`} aria-current={view === "board" ? "page" : undefined} className={tabClass(view === "board")}>
          <SquareKanban size={16} />
          กระดานงาน
          <span className="rounded-full bg-neutral-100 px-1.5 text-xs tabular-nums text-neutral-500 dark:bg-neutral-800">{openTasks}</span>
        </Link>
        <Link href={`/groups/${id}?tab=members`} aria-current={view === "members" ? "page" : undefined} className={tabClass(view === "members")}>
          <Users size={16} />
          สมาชิก
          <span className="rounded-full bg-neutral-100 px-1.5 text-xs tabular-nums text-neutral-500 dark:bg-neutral-800">{members.length}</span>
        </Link>
      </nav>

      {view === "board" ? (
        <KanbanBoard {...board} groupId={id} />
      ) : (
        <section className="card p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-medium">สมาชิกในกลุ่ม</h2>
            {available.length > 0 && (
              <AddMemberControl
                groupId={group.id}
                candidates={available.map((u) => ({ id: u.id, name: u.name, avatarKey: u.avatarKey, groupNames: u.memberships.map((m) => m.group.name) }))}
              />
            )}
          </div>
          <ul className="divide-y divide-neutral-100 dark:divide-neutral-800">
            {mainAdmins.map((a) => (
              <li key={a.id} className="flex items-center gap-3 py-3">
                <Avatar name={a.name} src={avatarUrl(a.avatarKey)} />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                    <span className="truncate">{a.name}</span>
                    <RoleBadge role="main" />
                  </p>
                  <p className="truncate text-xs text-neutral-500">ดูแลทุกกลุ่ม</p>
                </div>
              </li>
            ))}
            {members.map((m) => (
              <li key={m.id} className="flex items-center gap-3 py-3">
                <Link href={`/users/${m.id}`} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl hover:opacity-80">
                  <Avatar name={m.name} src={avatarUrl(m.avatarKey)} />
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                      <span className="truncate">{m.name}</span>
                      {m.isGroupAdmin && <RoleBadge role="sub" />}
                    </p>
                    <p className="truncate text-xs text-neutral-500">
                      @{m.username}
                      {m.studentId && ` · ${m.studentId}`} · {m._count.tasks} งาน
                      {m.otherGroups > 0 && ` · อยู่อีก ${m.otherGroups} กลุ่ม`}
                    </p>
                  </div>
                </Link>
                <GroupAdminToggle member={{ id: m.id, name: m.name, avatarKey: m.avatarKey, isGroupAdmin: m.isGroupAdmin }} groupId={group.id} groupName={group.name} />
                <RemoveFromGroupButton
                  person={{ id: m.id, name: m.name, avatarKey: m.avatarKey }}
                  group={{ id: group.id, name: group.name, color: group.color }}
                  isAdmin={m.isGroupAdmin}
                  otherGroups={m.otherGroups}
                />
              </li>
            ))}
            {members.length === 0 && <li className="py-8 text-center text-sm text-neutral-400">ยังไม่มีสมาชิก เพิ่มจากปุ่มด้านบนได้เลย</li>}
          </ul>
        </section>
      )}
    </>
  );
}
