import { prisma } from "./db";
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
  const me = await prisma.user.findUnique({ where: { id: userId }, select: { notificationsReadAt: true } });
  const readAt = me?.notificationsReadAt ?? new Date(0);
  const [rows, unread] = await Promise.all([
    prisma.activity.findMany({
      orderBy: { createdAt: "desc" },
      take,
      include: { actor: { select: { name: true, avatarKey: true } } },
    }),
    prisma.activity.count({ where: { createdAt: { gt: readAt } } }),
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
