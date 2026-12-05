import Link from "next/link";
import { Lock } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { CreateGroupButton } from "@/components/CreateGroupDialog";
import { RoleBadge } from "@/components/GroupRoles";
import { PageHeader } from "@/components/PageHeader";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { canCreateGroup, isMainAdmin, visibleGroupsWhere } from "@/lib/permissions";
import { avatarUrl, groupBadge, groupColor, type BadgeRole } from "@/lib/ui";

const ROLE_ORDER: Record<string, number> = { LEAD: 0, DEPUTY: 1, MEMBER: 2 };

const FILTERS = [
  { key: "active", label: "กำลังดำเนินการ" },
  { key: "closed", label: "ปิดแล้ว" },
  { key: "all", label: "ทั้งหมด" },
] as const;
type FilterKey = (typeof FILTERS)[number]["key"];

export default async function GroupsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status: statusParam } = await searchParams;
  const status: FilterKey = FILTERS.some((f) => f.key === statusParam) ? (statusParam as FilterKey) : "active";
  const me = await requireUser();
  const [groups, candidates, mainAdmins] = await Promise.all([
    prisma.group.findMany({
      where: await visibleGroupsWhere(me),
      orderBy: { name: "asc" },
      include: {
        createdBy: { select: { id: true, name: true, avatarKey: true } },
        memberships: { include: { user: { select: { id: true, name: true, avatarKey: true, role: true } } } },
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
    // ผู้ดูแลหลัก are in every group, so every card shows them.
    prisma.user.findMany({ where: { role: "ADMIN" }, orderBy: { createdAt: "asc" }, select: { id: true, name: true, avatarKey: true } }),
  ]);

  const active = groups.filter((g) => !g.closedAt);
  const closedList = groups.filter((g) => g.closedAt).sort((a, b) => b.closedAt!.getTime() - a.closedAt!.getTime());

  const renderCard = (g: (typeof groups)[number]) => {
            // ผู้ดูแลหลัก first (badge = their role in this group, if any), then everyone else by role.
            const adminRole = new Map(g.memberships.filter((m) => m.user.role === "ADMIN").map((m) => [m.userId, m.role]));
            const admins = mainAdmins.map((a) => ({
              user: a,
              badges: ["main", ...(a.id === g.createdById ? ["lead"] : adminRole.get(a.id) === "DEPUTY" ? ["deputy"] : [])] as BadgeRole[],
            }));
            const others = g.memberships
              .filter((m) => m.user.role !== "ADMIN")
              .sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || a.user.name.localeCompare(b.user.name, "th"))
              .map((m) => ({ user: m.user, badges: (m.role === "MEMBER" ? [] : [groupBadge(m.role)]) as BadgeRole[] }));
            const members = [...admins, ...others];
            return (
              <Link
                key={g.id}
                href={`/groups/${g.id}`}
                className={`card p-5 transition hover:border-neutral-300 dark:hover:border-neutral-700 ${g.closedAt ? "bg-neutral-50 opacity-75 hover:opacity-100 dark:bg-neutral-900/60" : ""}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className={`h-2.5 w-2.5 rounded-full ${groupColor(g.color).dot}`} />
                      <h2 className="font-medium">{g.name}</h2>
                    </div>
                    {g.description && <p className="mt-1 text-sm text-neutral-500">{g.description}</p>}
                  </div>
                  {g.closedAt ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-neutral-200/80 px-2 py-0.5 text-[11px] font-medium text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">
                      <Lock size={11} /> ปิดแล้ว
                    </span>
                  ) : (
                    <span className="shrink-0 text-xs text-neutral-500">{g._count.tasks} งาน</span>
                  )}
                </div>
                <ul className="mt-4 space-y-2">
                  {members.slice(0, 6).map(({ user: m, badges }) => (
                    <li key={m.id} className="flex items-center gap-2 text-sm">
                      <Avatar name={m.name} src={avatarUrl(m.avatarKey)} size="sm" />
                      <span className="truncate">{m.name}</span>
                      {badges.map((b) => (
                        <RoleBadge key={b} role={b} />
                      ))}
                    </li>
                  ))}
                  {members.length > 6 && <li className="text-xs text-neutral-500">และอีก {members.length - 6} คน</li>}
                  {members.length === 0 && <li className="text-sm text-neutral-400">ยังไม่มีสมาชิก</li>}
                </ul>
              </Link>
            );
  };

  return (
    <>
      <PageHeader
        title={isMainAdmin(me) ? "กลุ่มวิจัย" : "กลุ่มของฉัน"}
        subtitle={`${active.length} โปรเจ็คที่กำลังดำเนินการ${closedList.length ? ` · ปิดแล้ว ${closedList.length}` : ""}`}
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
        <>
          {/* Filter: active / closed / all */}
          <nav className="mb-5 inline-flex rounded-full bg-neutral-100 p-1 text-sm dark:bg-neutral-800" aria-label="กรองโปรเจ็ค">
            {FILTERS.map((f) => {
              const count = f.key === "active" ? active.length : f.key === "closed" ? closedList.length : groups.length;
              const on = status === f.key;
              return (
                <Link
                  key={f.key}
                  href={f.key === "active" ? "/groups" : `/groups?status=${f.key}`}
                  aria-current={on ? "page" : undefined}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-medium transition ${
                    on ? "bg-white text-neutral-900 shadow-sm dark:bg-neutral-900 dark:text-neutral-100" : "text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200"
                  }`}
                >
                  {f.key === "closed" && <Lock size={13} />}
                  {f.label}
                  <span className={`text-xs tabular-nums ${on ? "text-neutral-500" : "text-neutral-400"}`}>{count}</span>
                </Link>
              );
            })}
          </nav>

          {status === "closed" ? (
            closedList.length > 0 ? (
              <div className="grid gap-3 md:grid-cols-2">{closedList.map(renderCard)}</div>
            ) : (
              <p className="card px-6 py-10 text-center text-sm text-neutral-500">ยังไม่มีโปรเจ็คที่ปิดแล้ว</p>
            )
          ) : status === "active" ? (
            active.length > 0 ? (
              <div className="grid gap-3 md:grid-cols-2">{active.map(renderCard)}</div>
            ) : (
              <p className="card px-6 py-10 text-center text-sm text-neutral-500">ไม่มีโปรเจ็คที่กำลังดำเนินการ</p>
            )
          ) : (
            // ทั้งหมด: active first, then closed (most recently closed first)
            <div className="grid gap-3 md:grid-cols-2">{[...active, ...closedList].map(renderCard)}</div>
          )}
        </>
      )}
    </>
  );
}
