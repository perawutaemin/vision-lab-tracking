import { cookies } from "next/headers";
import { NotificationBell } from "@/components/NotificationBell";
import { Sidebar } from "@/components/Sidebar";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getNotifications } from "@/lib/notifications";
import { SIDEBAR_COOKIE, avatarUrl } from "@/lib/ui";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  const [groups, members, cookieStore, notifications] = await Promise.all([
    prisma.group.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, color: true, _count: { select: { memberships: true } } },
    }),
    prisma.user.count(), // the users page lists everyone, including admins
    cookies(),
    getNotifications(admin.id),
  ]);
  const bell = <NotificationBell initial={notifications} />;

  return (
    <div className="md:flex">
      <Sidebar
        admin={{ name: admin.name, username: admin.username, avatarUrl: avatarUrl(admin.avatarKey) }}
        groups={groups.map((g) => ({ ...g, memberCount: g._count.memberships }))}
        counts={{ members }}
        initialCollapsed={cookieStore.get(SIDEBAR_COOKIE)?.value === "collapsed"}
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
