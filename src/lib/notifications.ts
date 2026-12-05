import { prisma } from "./db";
import { visibleGroupIds } from "./permissions";
import { avatarUrl } from "./ui";

export type NotificationItem = {
  id: string;
  actorName: string;
  actorAvatar: string | null;
  text: string;
  href: string | null;
  createdAt: string;
  unread: boolean;
};

export async function getNotifications(userId: string, take = 30) {
  const me = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, role: true, notificationsReadAt: true } });
  if (!me) return { items: [], unread: 0 };
  const readAt = me.notificationsReadAt ?? new Date(0);
  // ผู้ดูแลหลัก see everything; everyone else sees activity in their own groups (and things about themselves).
  const ids = await visibleGroupIds(me);
  const scope = ids === "all" ? {} : { OR: [{ groupId: { in: ids } }, { href: `/users/${me.id}` }, { action: "announcement.lab" }] };
  const [rows, unread] = await Promise.all([
    prisma.activity.findMany({
      where: scope,
      orderBy: { createdAt: "desc" },
      take,
      include: { actor: { select: { name: true, avatarKey: true } } },
    }),
    prisma.activity.count({ where: { ...scope, createdAt: { gt: readAt } } }),
  ]);
  const items: NotificationItem[] = rows.map((a) => ({
    id: a.id,
    actorName: a.actor?.name ?? "ผู้ใช้ที่ถูกลบ",
    actorAvatar: avatarUrl(a.actor?.avatarKey),
    text: a.text,
    href: a.href,
    createdAt: a.createdAt.toISOString(),
    unread: a.createdAt > readAt,
  }));
  return { items, unread };
}
