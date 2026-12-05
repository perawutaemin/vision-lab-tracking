import { cookies } from "next/headers";
import { NotificationBell } from "@/components/NotificationBell";
import { Sidebar } from "@/components/Sidebar";
import type { SidebarOrder } from "@/app/actions";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getNotifications } from "@/lib/notifications";
import { unreadAnnouncements } from "@/lib/announcements";
import { isMainAdmin, visibleGroupsWhere } from "@/lib/permissions";
import { SIDEBAR_COOKIE, USER_ROLES, avatarUrl, userRole } from "@/lib/ui";

function parseOrder(raw: string | null): SidebarOrder | undefined {
  try {
    return raw ? (JSON.parse(raw) as SidebarOrder) : undefined;
  } catch {
    return undefined;
  }
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await requireUser();
  const admin = isMainAdmin(me);
  const [groups, users, cookieStore, notifications, unread] = await Promise.all([
    prisma.group.findMany({
      where: { AND: [await visibleGroupsWhere(me), { closedAt: null }] }, // closed projects live on the groups page
      orderBy: { name: "asc" },
      select: { id: true, name: true, color: true, _count: { select: { memberships: true } } },
    }),
    admin ? prisma.user.count() : Promise.resolve(0),
    cookies(),
    getNotifications(me.id),
    unreadAnnouncements(me),
  ]);
  const bell = <NotificationBell initial={notifications} />;

  return (
    <div className="md:flex">
      <Sidebar
        admin={{
          name: me.name,
          username: me.username,
          avatarUrl: avatarUrl(me.avatarKey),
          roleLabel: USER_ROLES.find((r) => r.key === userRole(me))!.label,
        }}
        isAdmin={admin}
        groups={groups.map((g) => ({ ...g, memberCount: g._count.memberships }))}
        counts={{ members: users, unreadAnnouncements: unread }}
        initialCollapsed={cookieStore.get(SIDEBAR_COOKIE)?.value === "collapsed"}
        order={parseOrder(me.sidebarOrder)}
        mobileHeaderRight={bell}
      />
      <main className="min-w-0 flex-1">
        <div className="sticky top-0 z-20 hidden h-14 items-center justify-end gap-2 border-b border-neutral-200/70 bg-white/80 px-6 backdrop-blur md:flex dark:border-neutral-800 dark:bg-neutral-900/80">
          {bell}
        </div>
        <div className="mx-auto max-w-6xl px-4 py-6 md:px-8 md:py-8">{children}</div>
      </main>
    </div>
  );
}
