"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { SESSION_COOKIE } from "@/lib/session";
import { GROUP_COLORS, isStatus, roleLabel, userRole, type UserRoleKey } from "@/lib/ui";
import bcrypt from "bcryptjs";
import { removeFiles } from "@/lib/storage";
import { groupHref, logActivity, q, statusLabel } from "@/lib/activity";

const str = (v: FormDataEntryValue | null) => (typeof v === "string" ? v.trim() : "");
const optional = (v: FormDataEntryValue | null) => str(v) || null;

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}

// ---------- Groups ----------
export type ActionResult = { ok: true; id: string } | { ok: false; error: string };

export async function createGroup(formData: FormData): Promise<ActionResult> {
  const me = await requireAdmin();
  const name = str(formData.get("name"));
  if (!name) return { ok: false, error: "กรุณาใส่ชื่อกลุ่ม" };
  const color = str(formData.get("color"));
  const memberIds = [...new Set(formData.getAll("memberIds").filter((v): v is string => typeof v === "string" && v.length > 0))];
  // Only students / sub-admins join groups; main admins already oversee every group.
  const members = memberIds.length
    ? await prisma.user.findMany({ where: { id: { in: memberIds }, role: "MEMBER" }, select: { id: true } })
    : [];
  const group = await prisma.group.create({
    data: {
      name,
      description: optional(formData.get("description")),
      color: color in GROUP_COLORS ? color : "blue",
      memberships: { create: members.map((m) => ({ userId: m.id })) },
    },
  });
  await logActivity(me.id, "group.created", `สร้างกลุ่ม ${q(name)}${members.length ? ` พร้อมสมาชิก ${members.length} คน` : ""}`, groupHref(group.id));
  revalidatePath("/", "layout");
  return { ok: true, id: group.id };
}

export async function deleteGroup(groupId: string) {
  const me = await requireAdmin();
  const group = await prisma.group.findUnique({ where: { id: groupId }, select: { name: true } });
  const files = await prisma.attachment.findMany({ where: { task: { groupId } }, select: { storageKey: true } });
  await prisma.group.delete({ where: { id: groupId } }); // cascades to tasks and attachment rows
  await removeFiles(files.map((f) => f.storageKey));
  if (group) await logActivity(me.id, "group.deleted", `ลบกลุ่ม ${q(group.name)}`, null);
  revalidatePath("/", "layout");
  redirect("/groups");
}

// ---------- Users ----------
export async function createUser(formData: FormData): Promise<ActionResult> {
  const me = await requireAdmin();
  const name = str(formData.get("name"));
  const email = str(formData.get("email")).toLowerCase();
  if (!name) return { ok: false, error: "กรุณาใส่ชื่อ-นามสกุล" };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "รูปแบบอีเมลไม่ถูกต้อง" };
  if (await prisma.user.findUnique({ where: { email } })) return { ok: false, error: "อีเมลนี้มีในระบบแล้ว" };
  const groupIds = [...new Set(formData.getAll("groupId").filter((v): v is string => typeof v === "string" && v.length > 0))];
  const groups = groupIds.length ? await prisma.group.findMany({ where: { id: { in: groupIds } }, select: { id: true, name: true } }) : [];
  const user = await prisma.user.create({
    data: {
      name,
      email,
      studentId: optional(formData.get("studentId")),
      memberships: { create: groups.map((g) => ({ groupId: g.id })) },
    },
  });
  const into = groups.length ? ` เข้ากลุ่ม ${groups.map((g) => g.name).join(", ")}` : "";
  await logActivity(me.id, "user.created", `เพิ่มผู้ใช้ ${name}${into}`, `/users/${user.id}`);
  revalidatePath("/", "layout");
  return { ok: true, id: user.id };
}

/** Add someone to a group (they keep their other groups). */
export async function addToGroup(userId: string, groupId: string) {
  const me = await requireAdmin();
  const [user, group] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { name: true, role: true } }),
    prisma.group.findUnique({ where: { id: groupId }, select: { name: true } }),
  ]);
  if (!user || !group || user.role !== "MEMBER") return;
  const existing = await prisma.membership.findUnique({ where: { userId_groupId: { userId, groupId } } });
  if (existing) return;
  await prisma.membership.create({ data: { userId, groupId } });
  await logActivity(me.id, "member.added", `เพิ่ม ${user.name} เข้ากลุ่ม ${group.name}`, groupHref(groupId));
  revalidatePath("/", "layout");
}

/** Remove someone from one group (their other groups are untouched). */
export async function removeFromGroup(userId: string, groupId: string) {
  const me = await requireAdmin();
  const m = await prisma.membership.findUnique({
    where: { userId_groupId: { userId, groupId } },
    include: { user: { select: { name: true } }, group: { select: { name: true } } },
  });
  if (!m) return;
  await prisma.membership.delete({ where: { userId_groupId: { userId, groupId } } });
  await logActivity(me.id, "member.removed", `นำ ${m.user.name} ออกจากกลุ่ม ${m.group.name}`, groupHref(groupId));
  revalidatePath("/", "layout");
}

/** Appoint or remove a ผู้ดูแลย่อย for one group. Only a ผู้ดูแลหลัก can do this. */
export async function setGroupAdmin(userId: string, groupId: string, makeAdmin: boolean) {
  const me = await requireAdmin();
  const m = await prisma.membership.findUnique({
    where: { userId_groupId: { userId, groupId } },
    include: { user: { select: { name: true } }, group: { select: { name: true } } },
  });
  if (!m || m.isAdmin === makeAdmin) return;
  await prisma.membership.update({ where: { userId_groupId: { userId, groupId } }, data: { isAdmin: makeAdmin } });
  await logActivity(
    me.id,
    makeAdmin ? "group.admin.added" : "group.admin.removed",
    makeAdmin ? `ตั้ง ${m.user.name} เป็นผู้ดูแลย่อยของกลุ่ม ${m.group.name}` : `ยกเลิกผู้ดูแลย่อยของ ${m.user.name} ในกลุ่ม ${m.group.name}`,
    groupHref(groupId),
  );
  revalidatePath("/", "layout");
}

/**
 * Change a user's role: นิสิต, ผู้ดูแลย่อย (of the chosen groups among the ones they belong to),
 * ผู้ดูแลหลัก (ADMIN: all groups, logs in with their email + the password set here).
 */
export async function setUserRole(
  userId: string,
  next: UserRoleKey,
  opts: { password?: string; groupIds?: string[] } = {},
): Promise<ActionResult> {
  const me = await requireAdmin();
  const user = await prisma.user.findUnique({ where: { id: userId }, include: { memberships: { include: { group: { select: { id: true, name: true } } } } } });
  if (!user) return { ok: false, error: "ไม่พบผู้ใช้" };
  const current = userRole(user);
  if (current === next && next !== "sub") return { ok: true, id: userId };
  if (userId === me.id) return { ok: false, error: "เปลี่ยนบทบาทของตัวเองไม่ได้ ให้ผู้ดูแลหลักคนอื่นเปลี่ยนให้" };
  if (current === "main" && (await prisma.user.count({ where: { role: "ADMIN" } })) <= 1) {
    return { ok: false, error: "ต้องมีผู้ดูแลหลักอย่างน้อย 1 คน" };
  }

  let detail = "";
  if (next === "main") {
    if (!opts.password || opts.password.length < 4) return { ok: false, error: "ตั้งรหัสผ่านอย่างน้อย 4 ตัวอักษร" };
    await prisma.$transaction([
      prisma.user.update({ where: { id: userId }, data: { role: "ADMIN", passwordHash: await bcrypt.hash(opts.password, 10) } }),
      // Main admins oversee every group, so per-group memberships no longer apply.
      prisma.membership.deleteMany({ where: { userId } }),
    ]);
  } else if (next === "sub") {
    const mine = new Set(user.memberships.map((m) => m.groupId));
    const chosen = (opts.groupIds ?? []).filter((id) => mine.has(id));
    if (user.memberships.length === 0) return { ok: false, error: "ต้องอยู่ในกลุ่มอย่างน้อย 1 กลุ่มก่อน" };
    if (chosen.length === 0) return { ok: false, error: "เลือกอย่างน้อย 1 กลุ่มที่จะให้ดูแล" };
    await prisma.$transaction([
      prisma.user.update({ where: { id: userId }, data: { role: "MEMBER", passwordHash: null } }),
      prisma.membership.updateMany({ where: { userId }, data: { isAdmin: false } }),
      prisma.membership.updateMany({ where: { userId, groupId: { in: chosen } }, data: { isAdmin: true } }),
    ]);
    detail = ` ของกลุ่ม ${user.memberships.filter((m) => chosen.includes(m.groupId)).map((m) => m.group.name).join(", ")}`;
  } else {
    await prisma.$transaction([
      prisma.user.update({ where: { id: userId }, data: { role: "MEMBER", passwordHash: null } }),
      prisma.membership.updateMany({ where: { userId }, data: { isAdmin: false } }),
    ]);
  }

  const text = current === next ? `เปลี่ยนกลุ่มที่ ${user.name} เป็นผู้ดูแลย่อย${detail}` : `เปลี่ยนบทบาท ${user.name} จาก${roleLabel(current)} เป็น${roleLabel(next)}${detail}`;
  await logActivity(me.id, "user.role", text, `/users/${userId}`);
  revalidatePath("/", "layout");
  return { ok: true, id: userId };
}

// ---------- Tasks ----------
export async function createTask(input: { title: string; status: string; groupId: string | null; assigneeId: string | null }) {
  const user = await requireAdmin();
  const title = input.title.trim();
  if (!title || !isStatus(input.status)) return;
  const last = await prisma.task.findFirst({
    where: { status: input.status, groupId: input.groupId ?? undefined },
    orderBy: { position: "desc" },
  });
  const task = await prisma.task.create({
    include: { group: { select: { name: true } } },
    data: {
      title,
      status: input.status,
      position: (last?.position ?? 0) + 1,
      groupId: input.groupId,
      assigneeId: input.assigneeId,
      createdById: user.id,
    },
  });
  await logActivity(user.id, "task.created", `เพิ่มการ์ด ${q(title)}${task.group ? ` ใน ${task.group.name}` : ""}`, groupHref(task.groupId));
  revalidatePath("/", "layout");
}

export async function moveTask(taskId: string, status: string, position: number) {
  const me = await requireAdmin();
  if (!isStatus(status) || !Number.isFinite(position)) return;
  const before = await prisma.task.findUnique({ where: { id: taskId }, select: { status: true } });
  const task = await prisma.task.update({ where: { id: taskId }, data: { status, position }, select: { title: true, groupId: true } });
  // Reordering within a column is noise; only log real status changes.
  if (before && before.status !== status) {
    await logActivity(me.id, "task.moved", `ย้าย ${q(task.title)} จาก ${statusLabel(before.status)} ไป ${statusLabel(status)}`, groupHref(task.groupId));
  }
  revalidatePath("/", "layout");
}

export async function updateTask(
  taskId: string,
  data: { title: string; description: string | null; assigneeId: string | null; groupId: string | null; dueDate: string | null },
) {
  const me = await requireAdmin();
  const title = data.title.trim();
  if (!title) return;
  const task = await prisma.task.update({
    where: { id: taskId },
    data: {
      title,
      description: data.description?.trim() || null,
      assigneeId: data.assigneeId,
      groupId: data.groupId,
      dueDate: data.dueDate ? new Date(data.dueDate) : null,
    },
  });
  await logActivity(me.id, "task.updated", `แก้ไขการ์ด ${q(title)}`, groupHref(task.groupId));
  revalidatePath("/", "layout");
}

export async function deleteTask(taskId: string) {
  const me = await requireAdmin();
  const files = await prisma.attachment.findMany({ where: { taskId }, select: { storageKey: true } });
  const task = await prisma.task.delete({ where: { id: taskId }, select: { title: true, groupId: true } });
  await removeFiles(files.map((f) => f.storageKey));
  await logActivity(me.id, "task.deleted", `ลบการ์ด ${q(task.title)}`, groupHref(task.groupId));
  revalidatePath("/", "layout");
}

// ---------- Notifications ----------
export async function markNotificationsRead() {
  const me = await requireAdmin();
  await prisma.user.update({ where: { id: me.id }, data: { notificationsReadAt: new Date() } });
}
