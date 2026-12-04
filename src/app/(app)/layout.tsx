import { cookies } from "next/headers";
import { Sidebar } from "@/components/Sidebar";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { SIDEBAR_COOKIE } from "@/lib/ui";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  const [groups, members, openTasks, cookieStore] = await Promise.all([
    prisma.group.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, color: true, _count: { select: { members: true } } },
    }),
    prisma.user.count({ where: { role: "MEMBER" } }),
    prisma.task.count({ where: { status: { not: "DONE" } } }),
    cookies(),
  ]);

  return (
    <div className="md:flex">
      <Sidebar
        admin={{ name: admin.name, email: admin.email }}
        groups={groups}
        counts={{ members, openTasks }}
        initialCollapsed={cookieStore.get(SIDEBAR_COOKIE)?.value === "collapsed"}
      />
      <main className="min-w-0 flex-1">
        <div className="mx-auto max-w-6xl px-4 py-6 md:px-8 md:py-10">{children}</div>
      </main>
    </div>
  );
}
