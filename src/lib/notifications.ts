import { prisma } from "./db";
import { memberGroupIds } from "./permissions";
import { avatarUrl } from "./ui";
import { todayStr } from "./daily";
import { dueStatus } from "./due";
import { notifyUser, q, taskHref } from "./activity";

export type NotificationItem = {
  id: string;
  actorName: string;
  actorAvatar: string | null;
  /** "due" = automatic due-date reminder (no person behind it). */
  kind: "activity" | "mention" | "due";
  text: string;
  href: string | null;
  createdAt: string;
  unread: boolean;
};

const DAY = 86_400_000;

/**
 * Due-date reminders for cards assigned to me (not done, in open projects): one notification each
 * for "due tomorrow", "due today" and "overdue", created the first time the bell checks.
 */
export async function ensureDueReminders(userId: string) {
  const today = todayStr();
  const tomorrowEnd = new Date(Date.parse(today) + DAY); // due dates are UTC midnight of their day
  const tasks = await prisma.task.findMany({
    where: {
      assignees: { some: { id: userId } },
      status: { not: "DONE" },
      dueDate: { not: null, lte: tomorrowEnd },
      OR: [{ groupId: null }, { group: { closedAt: null } }],
    },
    select: { id: true, title: true, status: true, dueDate: true, groupId: true },
  });
  for (const t of tasks) {
    const s = dueStatus(t.dueDate, t.status, today);
    if (!s || (s.kind !== "overdue" && s.kind !== "today" && s.kind !== "tomorrow")) continue;
    const day = t.dueDate!.toISOString().slice(0, 10);
    const text =
      s.kind === "overdue" ? `การ์ด ${q(t.title)} เลยกำหนดส่งแล้ว` : s.kind === "today" ? `การ์ด ${q(t.title)} ครบกำหนดส่งวันนี้` : `การ์ด ${q(t.title)} ครบกำหนดส่งพรุ่งนี้`;
    await notifyUser(null, userId, `task.due.${s.kind}`, text, taskHref(t.groupId, t.id), t.groupId, `due:${s.kind}:${t.id}:${userId}:${day}`);
  }
}

export async function getNotifications(userId: string, take = 30) {
  const me = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, role: true, notificationsReadAt: true, notificationsClearedAt: true } });
  if (!me) return { items: [], unread: 0 };
  await ensureDueReminders(me.id);
  const readAt = me.notificationsReadAt ?? new Date(0);
  // Activity from groups I'm a member of (ผู้ดูแลหลัก included: seeing every group doesn't mean
  // hearing about every group), plus things about me and lab-wide announcements.
  // Personal notifications (recipientId) only ever reach their recipient.
  const ids = await memberGroupIds(me);
  const shared = { OR: [{ groupId: { in: ids } }, { href: `/users/${me.id}` }, { action: "announcement.lab" }] };
  const scope = {
    OR: [{ AND: [{ recipientId: null }, shared] }, { recipientId: me.id }],
    ...(me.notificationsClearedAt && { createdAt: { gt: me.notificationsClearedAt } }),
  };
  const [rows, unread] = await Promise.all([
    prisma.activity.findMany({
      where: scope,
      orderBy: { createdAt: "desc" },
      take,
      include: { actor: { select: { name: true, avatarKey: true } } },
    }),
    prisma.activity.count({ where: { AND: [scope, { createdAt: { gt: readAt } }] } }),
  ]);
  const items: NotificationItem[] = rows.map((a) => {
    const kind = a.action.startsWith("task.due.") ? "due" : a.action === "comment.mention" ? "mention" : "activity";
    return {
      id: a.id,
      kind,
      actorName: kind === "due" ? "เตือนกำหนดส่ง" : (a.actor?.name ?? "ผู้ใช้ที่ถูกลบ"),
      actorAvatar: kind === "due" ? null : avatarUrl(a.actor?.avatarKey),
      text: a.text,
      href: a.href,
      createdAt: a.createdAt.toISOString(),
      unread: a.createdAt > readAt,
    };
  });
  return { items, unread };
}
