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
  const group = await prisma.group.create({
    data: { name, description: optional(formData.get("description")), color: color in GROUP_COLORS ? color : "blue" },
  });
  let added = 0;
  if (memberIds.length > 0) {
    // Only students/sub-admins can belong to a group; joining a new group ends any old sub-admin role.
    ({ count: added } = await prisma.user.updateMany({
      where: { id: { in: memberIds }, role: "MEMBER" },
      data: { groupId: group.id, isGroupAdmin: false },
    }));
  }
  await logActivity(me.id, "group.created", `สร้างกลุ่ม ${q(name)}${added ? ` พร้อมสมาชิก ${added} คน` : ""}`, groupHref(group.id));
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
  const user = await prisma.user.create({
    data: { name, email, studentId: optional(formData.get("studentId")), groupId: optional(formData.get("groupId")) },
    include: { group: { select: { name: true } } },
  });
  await logActivity(me.id, "user.created", `เพิ่มผู้ใช้ ${name}${user.group ? ` เข้ากลุ่ม ${user.group.name}` : ""}`, `/users/${user.id}`);
  revalidatePath("/", "layout");
  return { ok: true, id: user.id };
}

export async function setUserGroup(userId: string, groupId: string | null) {
  const me = await requireAdmin();
  const before = await prisma.user.findUnique({ where: { id: userId }, select: { name: true, groupId: true, group: { select: { name: true } } } });
  if (!before || before.groupId === groupId) return;
  // A sub-admin role belongs to the old group, so it ends when the member leaves it.
  const after = await prisma.user.update({ where: { id: userId }, data: { groupId, isGroupAdmin: false }, select: { group: { select: { name: true } } } });
  if (after.group) {
    const from = before.group ? ` จาก ${before.group.name}` : "";
    await logActivity(me.id, "member.moved", `ย้าย ${before.name}${from} ไปกลุ่ม ${after.group.name}`, groupHref(groupId));
  } else if (before.group) {
    await logActivity(me.id, "member.removed", `นำ ${before.name} ออกจากกลุ่ม ${before.group.name}`, `/users/${userId}`);
  }
  revalidatePath("/", "layout");
}

/** Appoint or remove a group's "admin รอง". Only the professor (main admin) can do this. */
export async function setGroupAdmin(userId: string, makeAdmin: boolean) {
  const me = await requireAdmin();
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { name: true, role: true, groupId: true, isGroupAdmin: true, group: { select: { name: true } } } });
  if (!user || user.role !== "MEMBER" || !user.groupId || !user.group || user.isGroupAdmin === makeAdmin) return;
  await prisma.user.update({ where: { id: userId }, data: { isGroupAdmin: makeAdmin } });
  await logActivity(
    me.id,
    makeAdmin ? "group.admin.added" : "group.admin.removed",
    makeAdmin ? `ตั้ง ${user.name} เป็นผู้ดูแลย่อยของกลุ่ม ${user.group.name}` : `ยกเลิกผู้ดูแลย่อยของ ${user.name} ในกลุ่ม ${user.group.name}`,
    groupHref(user.groupId),
  );
  revalidatePath("/", "layout");
}

/**
 * Change a user's role: นิสิต (MEMBER), ผู้ดูแลย่อย (MEMBER + isGroupAdmin in their group),
 * ผู้ดูแลหลัก (ADMIN: all groups, can log in with their email + a password set here).
 */
export async function setUserRole(userId: string, next: UserRoleKey, password?: string): Promise<ActionResult> {
  const me = await requireAdmin();
  const user = await prisma.user.findUnique({ where: { id: userId }, include: { group: { select: { name: true } } } });
  if (!user) return { ok: false, error: "ไม่พบผู้ใช้" };
  const current = userRole(user);
  if (current === next) return { ok: true, id: userId };
  if (userId === me.id) return { ok: false, error: "เปลี่ยนบทบาทของตัวเองไม่ได้ ให้ผู้ดูแลหลักคนอื่นเปลี่ยนให้" };

  if (current === "main") {
    const admins = await prisma.user.count({ where: { role: "ADMIN" } });
    if (admins <= 1) return { ok: false, error: "ต้องมีผู้ดูแลหลักอย่างน้อย 1 คน" };
  }

  if (next === "main") {
    if (!password || password.length < 4) return { ok: false, error: "ตั้งรหัสผ่านอย่างน้อย 4 ตัวอักษร" };
    await prisma.user.update({
      where: { id: userId },
      // Main admins oversee every group, so they leave their own group.
      data: { role: "ADMIN", passwordHash: await bcrypt.hash(password, 10), groupId: null, isGroupAdmin: false },
    });
  } else if (next === "sub") {
    if (!user.groupId) return { ok: false, error: "ต้องอยู่ในกลุ่มก่อนจึงจะเป็นผู้ดูแลย่อยได้ ย้ายเข้ากลุ่มก่อน" };
    await prisma.user.update({ where: { id: userId }, data: { role: "MEMBER", isGroupAdmin: true, passwordHash: null } });
  } else {
    await prisma.user.update({ where: { id: userId }, data: { role: "MEMBER", isGroupAdmin: false, passwordHash: null } });
  }

  const where = next === "sub" && user.group ? ` ของกลุ่ม ${user.group.name}` : "";
  await logActivity(me.id, "user.role", `เปลี่ยนบทบาท ${user.name} จาก${roleLabel(current)} เป็น${roleLabel(next)}${where}`, `/users/${userId}`);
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
