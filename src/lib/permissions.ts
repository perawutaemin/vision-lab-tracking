import { prisma } from "./db";

/** Per-group power. "ADMIN" = ผู้ดูแลหลัก: can see and manage every group, but is only a *member* of groups they were added to. */
export type GroupRole = "ADMIN" | "LEAD" | "DEPUTY" | "MEMBER";
type Who = { id: string; role: string };

export class Forbidden extends Error {
  constructor(message = "ไม่มีสิทธิ์ทำรายการนี้") {
    super(message);
  }
}

export const isMainAdmin = (u: Who) => u.role === "ADMIN";
/** ผู้ดูแลหลัก and ผู้ดูแลย่อย can create groups (a ผู้ดูแลย่อย becomes its หัวหน้าโปรเจ็ค; a ผู้ดูแลหลัก picks one). */
export const canCreateGroup = (u: Who) => u.role === "ADMIN" || u.role === "LEAD";

export async function groupRoleOf(u: Who, groupId: string): Promise<GroupRole | null> {
  if (isMainAdmin(u)) return "ADMIN";
  const m = await prisma.membership.findUnique({ where: { userId_groupId: { userId: u.id, groupId } }, select: { role: true } });
  return (m?.role as GroupRole | undefined) ?? null;
}

/** Rename/delete the group, appoint หัวหน้า/รองหัวหน้า. */
export const canManageGroup = (r: GroupRole | null) => r === "ADMIN" || r === "LEAD";
/** Add and remove ordinary members. */
export const canManageMembers = (r: GroupRole | null) => r === "ADMIN" || r === "LEAD" || r === "DEPUTY";
/** Cards and files: anyone in the group. */
export const canUseBoard = (r: GroupRole | null) => r !== null;

/** Throws Forbidden unless the check passes; returns the role. */
export async function assertGroup(u: Who, groupId: string | null | undefined, check: (r: GroupRole | null) => boolean) {
  if (!groupId) {
    if (isMainAdmin(u)) return "ADMIN" as const;
    throw new Forbidden();
  }
  const r = await groupRoleOf(u, groupId);
  if (!check(r)) throw new Forbidden();
  return r;
}

/** Groups the user actually belongs to (a stored membership), for anyone including ผู้ดูแลหลัก. */
export async function memberGroupIds(u: Who): Promise<string[]> {
  const rows = await prisma.membership.findMany({ where: { userId: u.id }, select: { groupId: true } });
  return rows.map((r) => r.groupId);
}

/** Group ids the user can see, or "all" for the ผู้ดูแลหลัก. */
export async function visibleGroupIds(u: Who): Promise<string[] | "all"> {
  if (isMainAdmin(u)) return "all";
  const rows = await prisma.membership.findMany({ where: { userId: u.id }, select: { groupId: true } });
  return rows.map((r) => r.groupId);
}

/** Prisma `where` for groups the user can see. */
export async function visibleGroupsWhere(u: Who) {
  const ids = await visibleGroupIds(u);
  return ids === "all" ? {} : { id: { in: ids } };
}

/** Closed (finished) projects are read-only: throws for any write into one. */
export async function assertGroupOpen(groupId: string | null | undefined) {
  if (!groupId) return;
  const g = await prisma.group.findUnique({ where: { id: groupId }, select: { closedAt: true } });
  if (g?.closedAt) throw new Forbidden("โปรเจ็คนี้ปิดแล้ว แก้ไขไม่ได้");
}
