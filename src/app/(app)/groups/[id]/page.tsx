import Link from "next/link";
import { notFound } from "next/navigation";
import { NotebookPen, SquareKanban, Users } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { BackLink } from "@/components/BackLink";
import { DeleteGroupButton } from "@/components/DeleteGroupButton";
import { ClosedBanner, CloseProjectButton } from "@/components/ProjectStatus";
import { GroupRoleSelect, RoleBadge } from "@/components/GroupRoles";
import { KanbanBoard } from "@/components/KanbanBoard";
import { AddMemberControl, RemoveFromGroupButton } from "@/components/Membership";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { canManageGroup, canManageMembers, groupRoleOf, isMainAdmin } from "@/lib/permissions";
import { getBoardData } from "@/lib/queries";
import { todayStr } from "@/lib/daily";
import { DailyTab } from "./DailyTab";
import { GROUP_ROLE_LABEL, avatarUrl, groupBadge, groupColor, type GroupRoleKey } from "@/lib/ui";

const ROLE_ORDER: Record<string, number> = { LEAD: 0, DEPUTY: 1, MEMBER: 2 };
// Member rows: name grows, then a fixed role column and a fixed action column (stacks on phones).
const ROW = "flex flex-wrap items-center gap-x-3 gap-y-2 py-3 sm:flex-nowrap";
const ROLE_COL = "flex h-9 flex-1 items-center sm:w-44 sm:flex-none sm:shrink-0";
const ACTION_COL = "flex h-9 items-center justify-end sm:w-24 sm:shrink-0";

export default async function GroupPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; month?: string; date?: string; task?: string }>;
}) {
  const { id } = await params;
  const { tab, month, date, task: openTask } = await searchParams;
  const view = tab === "members" ? "members" : tab === "daily" ? "daily" : "board";

  const me = await requireUser();
  const myRole = await groupRoleOf(me, id);
  if (!myRole) notFound(); // not in this group (and not ผู้ดูแลหลัก): behave as if it doesn't exist

  const group = await prisma.group.findUnique({
    where: { id },
    include: {
      createdBy: { select: { id: true, name: true, avatarKey: true } },
      closedBy: { select: { name: true } },
      memberships: { include: { user: { include: { _count: { select: { createdTasks: true, memberships: true } } } } } },
    },
  });
  if (!group) notFound();

  const closed = !!group.closedAt;
  const canCloseOrDelete = canManageGroup(myRole);
  // A closed project is read-only: no role or membership changes either.
  const manageGroup = canCloseOrDelete && !closed;
  const manageMembers = canManageMembers(myRole) && !closed;

  // ผู้ดูแลหลัก are listed separately (they're in every group); a stored membership only carries their group role.
  const adminGroupRole = new Map(group.memberships.filter((m) => m.user.role === "ADMIN").map((m) => [m.userId, m.role as GroupRoleKey]));
  const members = group.memberships
    .filter((m) => m.user.role !== "ADMIN")
    .map((m) => ({ ...m.user, groupRole: m.role as GroupRoleKey, otherGroups: m.user._count.memberships - 1 }))
    .sort((a, b) => ROLE_ORDER[a.groupRole] - ROLE_ORDER[b.groupRole] || a.name.localeCompare(b.name, "th"));
  // หัวหน้าโปรเจ็ค = the group's creator (fixed); then any รองหัวหน้า.
  const lead = group.createdBy;
  const deputies = members.filter((m) => m.groupRole === "DEPUTY");

  const [board, available, mainAdmins, dailyToday] = await Promise.all([
    getBoardData({ groupId: id }),
    manageMembers
      ? prisma.user.findMany({
          where: { role: { not: "ADMIN" }, memberships: { none: { groupId: id } } },
          orderBy: { name: "asc" },
          select: { id: true, name: true, avatarKey: true, memberships: { select: { group: { select: { name: true } } } } },
        })
      : Promise.resolve([]),
    // ผู้ดูแลหลัก are in every group automatically.
    prisma.user.findMany({ where: { role: "ADMIN" }, orderBy: { createdAt: "asc" }, select: { id: true, name: true, avatarKey: true } }),
    prisma.dailyLog.count({ where: { groupId: id, date: todayStr() } }),
  ]);
  const openTasks = board.tasks.filter((t) => t.status !== "DONE").length;
  const done = board.tasks.length - openTasks;
  const pct = board.tasks.length ? Math.round((done / board.tasks.length) * 100) : 0;
  const color = groupColor(group.color);

  /** Who may remove this member: never the หัวหน้าโปรเจ็ค (creator); รองหัวหน้า only ordinary members. */
  const canRemove = (m: (typeof members)[number]) =>
    manageMembers && m.id !== me.id && m.groupRole !== "LEAD" && (myRole === "ADMIN" || myRole === "LEAD" || m.groupRole === "MEMBER");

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
        <BackLink href="/groups" label={isMainAdmin(me) ? "กลุ่มวิจัยทั้งหมด" : "กลุ่มของฉัน"} />
        {canCloseOrDelete && (
          <div className="flex flex-wrap gap-2">
            {!closed && <CloseProjectButton groupId={id} groupName={group.name} total={board.tasks.length} done={done} />}
            <DeleteGroupButton groupId={id} groupName={group.name} taskCount={board.tasks.length} memberCount={members.length} />
          </div>
        )}
      </div>

      {closed && (
        <div className="mt-5">
          <ClosedBanner groupId={id} closedAt={group.closedAt!.toISOString()} closedBy={group.closedBy?.name ?? null} canReopen={canCloseOrDelete} />
        </div>
      )}
      <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <span className={`h-3 w-3 shrink-0 rounded-full ${color.dot}`} />
            <h1 className="truncate text-2xl font-semibold tracking-tight">{group.name}</h1>
            {myRole !== "ADMIN" && <span className="text-xs text-neutral-500">คุณเป็น{GROUP_ROLE_LABEL[myRole]}</span>}
          </div>
          {group.description && <p className="mt-1 text-sm text-neutral-500">{group.description}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            {lead && (
              <span className="inline-flex items-center gap-1.5">
                <Avatar name={lead.name} src={avatarUrl(lead.avatarKey)} size="sm" />
                <span className="font-medium">{lead.name}</span>
                {mainAdmins.some((a) => a.id === lead.id) && <RoleBadge role="main" />}
                <RoleBadge role="lead" />
              </span>
            )}
            {[...mainAdmins.filter((a) => adminGroupRole.get(a.id) === "DEPUTY" && a.id !== group.createdById), ...deputies].map((m) => (
              <span key={m.id} className="inline-flex items-center gap-1.5">
                <Avatar name={m.name} src={avatarUrl(m.avatarKey)} size="sm" />
                <span className="font-medium">{m.name}</span>
                {mainAdmins.some((a) => a.id === m.id) && <RoleBadge role="main" />}
                <RoleBadge role="deputy" />
              </span>
            ))}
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
              <span>
                เสร็จแล้ว {done}/{board.tasks.length}
              </span>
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
        <Link href={`/groups/${id}?tab=daily`} aria-current={view === "daily" ? "page" : undefined} className={tabClass(view === "daily")} title="วันนี้เขียนแล้วกี่คน">
          <NotebookPen size={16} />
          Daily
          <span className="rounded-full bg-neutral-100 px-1.5 text-xs tabular-nums text-neutral-500 dark:bg-neutral-800">{dailyToday}</span>
        </Link>
        <Link href={`/groups/${id}?tab=members`} aria-current={view === "members" ? "page" : undefined} className={tabClass(view === "members")}>
          <Users size={16} />
          สมาชิก
          <span className="rounded-full bg-neutral-100 px-1.5 text-xs tabular-nums text-neutral-500 dark:bg-neutral-800">{members.length}</span>
        </Link>
      </nav>

      {view === "board" ? (
        <KanbanBoard {...board} groupId={id} readOnly={closed} openTaskId={board.tasks.some((t) => t.id === openTask) ? openTask : undefined} me={{ id: me.id, name: me.name, avatarKey: me.avatarKey, isAdmin: isMainAdmin(me) }} />
      ) : view === "daily" ? (
        <DailyTab
          groupId={id}
          me={me}
          isAdmin={isMainAdmin(me)}
          people={members.map((m) => ({ id: m.id, name: m.name, avatarKey: m.avatarKey }))}
          month={month}
          date={date}
          readOnly={closed}
        />
      ) : (
        <section className="card p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-medium">สมาชิกในกลุ่ม</h2>
            {manageMembers && available.length > 0 && (
              <AddMemberControl
                groupId={group.id}
                candidates={available.map((u) => ({ id: u.id, name: u.name, avatarKey: u.avatarKey, groupNames: u.memberships.map((m) => m.group.name) }))}
              />
            )}
          </div>
          <ul className="divide-y divide-neutral-100 dark:divide-neutral-800">
            {/* Fixed-width columns (role, remove) so controls line up on every row. */}
            {mainAdmins.map((a) => (
              <li key={a.id} className={ROW}>
                <div className="flex min-w-0 basis-full items-center gap-3 sm:basis-auto sm:flex-1">
                  <Avatar name={a.name} src={avatarUrl(a.avatarKey)} />
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium">
                      <span className="truncate">{a.name}</span>
                      {a.id === me.id && <span className="text-xs font-normal text-neutral-400">(คุณ)</span>}
                      <RoleBadge role="main" />
                    </p>
                  </div>
                </div>
                <div className={ROLE_COL}>
                  <GroupRoleSelect
                    userId={a.id}
                    groupId={group.id}
                    current={a.id === group.createdById ? "LEAD" : (adminGroupRole.get(a.id) ?? "MEMBER")}
                    canEdit={manageGroup}
                    className="w-full"
                  />
                </div>
                <div className={ACTION_COL} />
              </li>
            ))}
            {members.map((m) => (
              <li key={m.id} className={ROW}>
                <div className="flex min-w-0 basis-full items-center gap-3 sm:basis-auto sm:flex-1">
                  <Avatar name={m.name} src={avatarUrl(m.avatarKey)} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {m.name}
                      {m.id === me.id && <span className="ml-1.5 text-xs font-normal text-neutral-400">(คุณ)</span>}
                    </p>
                  </div>
                </div>
                <div className={ROLE_COL}>
                  <GroupRoleSelect
                    userId={m.id}
                    groupId={group.id}
                    current={m.groupRole}
                    canEdit={manageGroup && !(myRole === "LEAD" && m.id === me.id)}
                    className="w-full"
                  />
                </div>
                <div className={ACTION_COL}>
                  {canRemove(m) && (
                    <RemoveFromGroupButton
                      person={{ id: m.id, name: m.name, avatarKey: m.avatarKey }}
                      group={{ id: group.id, name: group.name, color: group.color }}
                      isAdmin={m.groupRole !== "MEMBER"}
                      otherGroups={m.otherGroups}
                    />
                  )}
                </div>
              </li>
            ))}
            {members.length === 0 && <li className="py-8 text-center text-sm text-neutral-400">ยังไม่มีสมาชิก</li>}
          </ul>
        </section>
      )}
    </>
  );
}
