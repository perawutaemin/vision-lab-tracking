import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { groupRoleOf, isMainAdmin, visibleGroupIds } from "./permissions";

type Who = { id: string; role: string };

/** Announcements the user can read: lab-wide ones plus those of their groups (all for ผู้ดูแลหลัก). */
export async function visibleAnnouncementsWhere(u: Who): Promise<Prisma.AnnouncementWhereInput> {
  const ids = await visibleGroupIds(u);
  return ids === "all" ? {} : { OR: [{ groupId: null }, { groupId: { in: ids } }] };
}

/** Lab-wide: ผู้ดูแลหลัก only. A group: its หัวหน้าโปรเจ็ค / รองหัวหน้า (or ผู้ดูแลหลัก). */
export async function canPostTo(u: Who, groupId: string | null) {
  if (!groupId) return isMainAdmin(u);
  const r = await groupRoleOf(u, groupId);
  return r === "ADMIN" || r === "LEAD" || r === "DEPUTY";
}

/** Groups where the user may post (for the composer's "ประกาศถึง" list). */
export async function postableGroups(u: Who) {
  if (isMainAdmin(u)) return prisma.group.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, color: true } });
  const rows = await prisma.membership.findMany({
    where: { userId: u.id, role: { in: ["LEAD", "DEPUTY"] } },
    select: { group: { select: { id: true, name: true, color: true } } },
    orderBy: { group: { name: "asc" } },
  });
  return rows.map((r) => r.group);
}

/** Edit / pin / delete: the author, the ผู้ดูแลหลัก, or the หัวหน้าโปรเจ็ค of that group. */
export async function canModerate(u: Who, a: { authorId: string | null; groupId: string | null }) {
  if (isMainAdmin(u) || a.authorId === u.id) return true;
  return a.groupId ? (await groupRoleOf(u, a.groupId)) === "LEAD" : false;
}

export async function unreadAnnouncements(u: Who & { announcementsReadAt: Date | null }) {
  return prisma.announcement.count({
    where: { AND: [await visibleAnnouncementsWhere(u), { createdAt: { gt: u.announcementsReadAt ?? new Date(0) } }, { NOT: { authorId: u.id } }] },
  });
}
