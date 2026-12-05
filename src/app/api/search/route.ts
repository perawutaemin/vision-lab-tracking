import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isMainAdmin, visibleGroupIds } from "@/lib/permissions";
import { visibleAnnouncementsWhere } from "@/lib/announcements";
import { STATUSES, avatarUrl } from "@/lib/ui";
import { taskHref } from "@/lib/activity";

export const dynamic = "force-dynamic";

export type SearchHit = {
  type: "task" | "group" | "announcement" | "user";
  id: string;
  title: string;
  subtitle: string;
  href: string;
  color?: string;
  avatar?: string | null;
};

/** ⌘K search across what the current user can see: cards, projects, announcements (and people for ผู้ดูแลหลัก). */
export async function GET(req: NextRequest) {
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 100);
  if (q.length < 1) return NextResponse.json({ hits: [] });

  const ids = await visibleGroupIds(me);
  const inGroups = ids === "all" ? {} : { id: { in: ids } };
  const admin = isMainAdmin(me);

  const [tasks, groups, announcements, users] = await Promise.all([
    prisma.task.findMany({
      where: {
        group: inGroups,
        OR: [{ title: { contains: q } }, { description: { contains: q } }, { checklist: { some: { text: { contains: q } } } }],
      },
      orderBy: { updatedAt: "desc" },
      take: 8,
      select: { id: true, title: true, status: true, groupId: true, group: { select: { name: true, color: true, closedAt: true } } },
    }),
    prisma.group.findMany({
      where: { ...inGroups, OR: [{ name: { contains: q } }, { description: { contains: q } }] },
      orderBy: { name: "asc" },
      take: 5,
      select: { id: true, name: true, color: true, closedAt: true, _count: { select: { memberships: true } } },
    }),
    prisma.announcement.findMany({
      where: { AND: [await visibleAnnouncementsWhere(me), { OR: [{ title: { contains: q } }, { content: { contains: q } }] }] },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { id: true, title: true, group: { select: { name: true } }, createdAt: true },
    }),
    admin
      ? prisma.user.findMany({
          where: { OR: [{ name: { contains: q } }, { username: { contains: q } }, { studentId: { contains: q } }] },
          orderBy: { name: "asc" },
          take: 5,
          select: { id: true, name: true, username: true, avatarKey: true },
        })
      : Promise.resolve([]),
  ]);

  const statusLabel = (s: string) => STATUSES.find((x) => x.key === s)?.label ?? s;
  const hits: SearchHit[] = [
    ...tasks.map((t) => ({
      type: "task" as const,
      id: t.id,
      title: t.title,
      subtitle: [t.group?.name, statusLabel(t.status), t.group?.closedAt ? "ปิดแล้ว" : null].filter(Boolean).join(" · "),
      href: taskHref(t.groupId, t.id) ?? "/",
      color: t.group?.color,
    })),
    ...groups.map((g) => ({
      type: "group" as const,
      id: g.id,
      title: g.name,
      subtitle: `${g._count.memberships} สมาชิก${g.closedAt ? " · ปิดแล้ว" : ""}`,
      href: `/groups/${g.id}`,
      color: g.color,
    })),
    ...announcements.map((a) => ({
      type: "announcement" as const,
      id: a.id,
      title: a.title,
      subtitle: `ประกาศ · ${a.group?.name ?? "ทั้งแล็บ"}`,
      href: `/announcements#${a.id}`,
    })),
    ...users.map((u) => ({
      type: "user" as const,
      id: u.id,
      title: u.name,
      subtitle: `@${u.username}`,
      href: `/users/${u.id}`,
      avatar: avatarUrl(u.avatarKey),
    })),
  ];
  return NextResponse.json({ hits }, { headers: { "Cache-Control": "no-store" } });
}
