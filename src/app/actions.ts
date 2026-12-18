"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { requireAdmin, requireUser } from "@/lib/auth";
import { SESSION_COOKIE } from "@/lib/session";
import { GROUP_COLORS, GROUP_ROLE_LABEL, isStatus, roleLabel, userRole, type GroupRoleKey, type UserRoleKey } from "@/lib/ui";
import { removeFiles } from "@/lib/storage";
import { groupHref, logActivity, notifyUser, q, statusLabel, taskHref } from "@/lib/activity";
import { MENTION_RE, mentionedIds, stripMentions } from "@/lib/mentions";
import { Forbidden, assertGroup, assertGroupOpen, canCreateGroup, canManageGroup, canManageMembers, canUseBoard, groupRoleOf, isMainAdmin } from "@/lib/permissions";
import { isDateStr, thaiDateLabel, todayStr } from "@/lib/daily";
import { canModerate, canPostTo } from "@/lib/announcements";

const str = (v: FormDataEntryValue | null) => (typeof v === "string" ? v.trim() : "");
const optional = (v: FormDataEntryValue | null) => str(v) || null;
const done = () => revalidatePath("/", "layout");
const USERNAME_RE = /^[a-z0-9._@-]{3,64}$/;

export type ActionResult = { ok: true; id: string } | { ok: false; error: string };

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}

// ---------- Groups ----------

/** ผู้ดูแลหลัก or a ผู้ดูแลย่อย can create groups. Whoever creates a group is its หัวหน้าโปรเจ็ค, permanently. */
export async function createGroup(formData: FormData): Promise<ActionResult> {
  const me = await requireUser();
  if (!canCreateGroup(me)) return { ok: false, error: "บัญชีนี้สร้างกลุ่มไม่ได้" };
  const name = str(formData.get("name"));
  if (!name) return { ok: false, error: "กรุณาใส่ชื่อกลุ่ม" };
  const color = str(formData.get("color"));
  const ids = (key: string) => [...new Set(formData.getAll(key).filter((v): v is string => typeof v === "string" && v.length > 0))];

  // หัวหน้าโปรเจ็ค: a ผู้ดูแลย่อย creator is always the หัวหน้า; a ผู้ดูแลหลัก picks one (or none yet).
  const leadId = isMainAdmin(me) ? str(formData.get("leadId")) || null : me.id;
  const deputyIds = ids("deputyIds").filter((id) => id !== leadId);
  const memberIds = ids("memberIds").filter((id) => id !== leadId && !deputyIds.includes(id));
  const roles = new Map<string, GroupRoleKey>([
    ...(leadId ? [[leadId, "LEAD"] as const] : []),
    ...deputyIds.map((id) => [id, "DEPUTY"] as const),
    ...memberIds.map((id) => [id, "MEMBER"] as const),
  ]);
  const found = await prisma.user.findMany({ where: { id: { in: [...roles.keys()] } }, select: { id: true } });
  const valid = new Set(found.map((u) => u.id));
  if (leadId && !valid.has(leadId)) return { ok: false, error: "ไม่พบผู้ใช้ที่เลือกเป็นหัวหน้าโปรเจ็ค" };
  const memberships = [...roles].filter(([id]) => valid.has(id)).map(([userId, role]) => ({ userId, role }));

  const group = await prisma.group.create({
    data: {
      name,
      description: optional(formData.get("description")),
      color: color in GROUP_COLORS ? color : "blue",
      createdById: me.id,
      memberships: { create: memberships },
    },
  });
  const others = memberships.filter((m) => m.userId !== me.id).length;
  const extra = others ? ` พร้อมสมาชิก ${others} คน` : "";
  await logActivity(me.id, "group.created", `สร้างกลุ่ม ${q(name)}${extra}`, groupHref(group.id), group.id);
  done();
  return { ok: true, id: group.id };
}

export async function deleteGroup(groupId: string) {
  const me = await requireUser();
  await assertGroup(me, groupId, canManageGroup);
  const group = await prisma.group.findUnique({ where: { id: groupId }, select: { name: true } });
  const files = await prisma.attachment.findMany({ where: { task: { groupId } }, select: { storageKey: true } });
  await prisma.group.delete({ where: { id: groupId } }); // cascades to tasks, memberships and attachment rows
  await removeFiles(files.map((f) => f.storageKey));
  if (group) await logActivity(me.id, "group.deleted", `ลบกลุ่ม ${q(group.name)}`, null, groupId);
  done();
  redirect("/groups");
}

/** Close (finish) a project: it becomes read-only. ผู้ดูแลหลัก or the group's หัวหน้าโปรเจ็ค. */
export async function closeProject(groupId: string): Promise<ActionResult> {
  const me = await requireUser();
  await assertGroup(me, groupId, canManageGroup);
  const g = await prisma.group.findUnique({ where: { id: groupId }, select: { name: true, closedAt: true } });
  if (!g) return { ok: false, error: "ไม่พบกลุ่ม" };
  if (g.closedAt) return { ok: true, id: groupId };
  await prisma.group.update({ where: { id: groupId }, data: { closedAt: new Date(), closedById: me.id } });
  await logActivity(me.id, "group.closed", `ปิดโปรเจ็ค ${q(g.name)}`, groupHref(groupId), groupId);
  done();
  return { ok: true, id: groupId };
}

export async function reopenProject(groupId: string): Promise<ActionResult> {
  const me = await requireUser();
  await assertGroup(me, groupId, canManageGroup);
  const g = await prisma.group.findUnique({ where: { id: groupId }, select: { name: true, closedAt: true } });
  if (!g) return { ok: false, error: "ไม่พบกลุ่ม" };
  if (!g.closedAt) return { ok: true, id: groupId };
  await prisma.group.update({ where: { id: groupId }, data: { closedAt: null, closedById: null } });
  await logActivity(me.id, "group.reopened", `เปิดโปรเจ็ค ${q(g.name)} อีกครั้ง`, groupHref(groupId), groupId);
  done();
  return { ok: true, id: groupId };
}

/** Add someone to a group (they keep their other groups). หัวหน้า / รองหัวหน้า / ผู้ดูแลหลัก. */
export async function addToGroup(userId: string, groupId: string) {
  const me = await requireUser();
  await assertGroup(me, groupId, canManageMembers);
  await assertGroupOpen(groupId);
  const [user, group] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { name: true, role: true } }),
    prisma.group.findUnique({ where: { id: groupId }, select: { name: true } }),
  ]);
  if (!user || !group) return;
  if (await prisma.membership.findUnique({ where: { userId_groupId: { userId, groupId } } })) return;
  await prisma.membership.create({ data: { userId, groupId, role: "MEMBER" } });
  await logActivity(me.id, "member.added", `เพิ่ม ${user.name} เข้ากลุ่ม ${group.name}`, groupHref(groupId), groupId);
  done();
}

/**
 * Remove someone from one group (their other groups are untouched).
 * รองหัวหน้า can remove ordinary members only; หัวหน้า can remove anyone but themselves.
 */
export async function removeFromGroup(userId: string, groupId: string) {
  const me = await requireUser();
  const myRole = await assertGroup(me, groupId, canManageMembers);
  await assertGroupOpen(groupId);
  const m = await prisma.membership.findUnique({
    where: { userId_groupId: { userId, groupId } },
    include: { user: { select: { name: true } }, group: { select: { name: true } } },
  });
  if (!m) return;
  if (m.role === "LEAD") throw new Forbidden("นำหัวหน้าโปรเจ็คออกไม่ได้ ให้เปลี่ยนหัวหน้าเป็นคนอื่นก่อน");
  if (myRole === "DEPUTY" && m.role !== "MEMBER") throw new Forbidden("รองหัวหน้านำออกได้เฉพาะสมาชิกทั่วไป");
  await prisma.membership.delete({ where: { userId_groupId: { userId, groupId } } });
  await logActivity(me.id, "member.removed", `นำ ${m.user.name} ออกจากกลุ่ม ${m.group.name}`, groupHref(groupId), groupId);
  done();
}

/**
 * Set a member's role inside a group. ผู้ดูแลหลัก or the group's หัวหน้าโปรเจ็ค can switch people between
 * รองหัวหน้า and สมาชิก; only a ผู้ดูแลหลัก can make someone หัวหน้าโปรเจ็ค (the old หัวหน้า becomes สมาชิก).
 */
export async function setMemberRole(userId: string, groupId: string, role: GroupRoleKey): Promise<ActionResult> {
  const me = await requireUser();
  const myRole = await groupRoleOf(me, groupId);
  if (!canManageGroup(myRole)) return { ok: false, error: "เฉพาะหัวหน้าโปรเจ็คหรือผู้ดูแลหลักเท่านั้น" };
  await assertGroupOpen(groupId);
  if (role !== "LEAD" && role !== "DEPUTY" && role !== "MEMBER") return { ok: false, error: "บทบาทไม่ถูกต้อง" };
  if (role === "LEAD" && myRole !== "ADMIN") return { ok: false, error: "เฉพาะผู้ดูแลหลักที่เปลี่ยนหัวหน้าโปรเจ็คได้" };
  const [target, group, m] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { name: true } }),
    prisma.group.findUnique({ where: { id: groupId }, select: { name: true } }),
    prisma.membership.findUnique({ where: { userId_groupId: { userId, groupId } } }),
  ]);
  if (!target || !group) return { ok: false, error: "ไม่พบข้อมูล" };
  if (!m) return { ok: false, error: "คนนี้ไม่ได้อยู่ในกลุ่ม" };
  if (m.role === role) return { ok: true, id: userId };
  if (m.role === "LEAD") return { ok: false, error: "เปลี่ยนหัวหน้าโปรเจ็คโดยตั้งคนอื่นเป็นหัวหน้าแทน" };
  await prisma.$transaction([
    ...(role === "LEAD" ? [prisma.membership.updateMany({ where: { groupId, role: "LEAD" }, data: { role: "MEMBER" } })] : []),
    prisma.membership.update({ where: { userId_groupId: { userId, groupId } }, data: { role } }),
  ]);
  await logActivity(me.id, "group.role", `ตั้ง ${target.name} เป็น${GROUP_ROLE_LABEL[role]}ของกลุ่ม ${group.name}`, groupHref(groupId), groupId);
  done();
  return { ok: true, id: userId };
}

// ---------- Users (ผู้ดูแลหลัก only) ----------

export async function createUser(formData: FormData): Promise<ActionResult> {
  const me = await requireAdmin();
  const name = str(formData.get("name"));
  const username = str(formData.get("username")).toLowerCase();
  const studentId = str(formData.get("studentId"));
  const password = String(formData.get("password") ?? "");
  if (!name) return { ok: false, error: "กรุณาใส่ชื่อ-นามสกุล" };
  if (!username) return { ok: false, error: "กรุณาใส่ Username" };
  if (!USERNAME_RE.test(username)) {
    return { ok: false, error: "Username ใช้ได้เฉพาะ a-z, 0-9, จุด, ขีดกลาง, ขีดล่าง, @ และยาว 3–64 ตัว" };
  }
  if (!studentId) return { ok: false, error: "กรุณาใส่รหัสนิสิต" };
  if (password.length < 4) return { ok: false, error: "รหัสผ่านอย่างน้อย 4 ตัวอักษร" };
  if (await prisma.user.findUnique({ where: { username } })) return { ok: false, error: "Username นี้มีคนใช้แล้ว" };
  if (await prisma.user.findFirst({ where: { studentId } })) return { ok: false, error: "รหัสนิสิตนี้มีในระบบแล้ว" };
  const user = await prisma.user.create({ data: { name, username, studentId, passwordHash: await bcrypt.hash(password, 10) } });
  await logActivity(me.id, "user.created", `เพิ่มผู้ใช้ ${name}`, `/users/${user.id}`);
  done();
  return { ok: true, id: user.id };
}

/** ผู้ดูแลหลัก fixes someone's name, username or student ID (e.g. a typo). Sessions are keyed by id, so a new username takes effect at the next login without logging them out. */
export async function updateUser(userId: string, formData: FormData): Promise<ActionResult> {
  const me = await requireAdmin();
  const name = str(formData.get("name"));
  const username = str(formData.get("username")).toLowerCase();
  const studentId = optional(formData.get("studentId"));
  if (!name) return { ok: false, error: "กรุณาใส่ชื่อ-นามสกุล" };
  if (!USERNAME_RE.test(username)) {
    return { ok: false, error: "Username ใช้ได้เฉพาะ a-z, 0-9, จุด, ขีดกลาง, ขีดล่าง, @ และยาว 3–64 ตัว" };
  }
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } });
  if (!user) return { ok: false, error: "ไม่พบผู้ใช้" };
  if (await prisma.user.findFirst({ where: { username, NOT: { id: userId } } })) return { ok: false, error: "Username นี้มีคนใช้แล้ว" };
  if (studentId && (await prisma.user.findFirst({ where: { studentId, NOT: { id: userId } } }))) return { ok: false, error: "รหัสนิสิตนี้มีในระบบแล้ว" };
  await prisma.user.update({ where: { id: userId }, data: { name, username, studentId } });
  await logActivity(me.id, "user.updated", `แก้ไขข้อมูลของ ${name}`, `/users/${userId}`);
  done();
  return { ok: true, id: userId };
}

/**
 * ผู้ดูแลหลัก removes an account. Their cards, comments, files and activity stay (shown as
 * "ผู้ใช้ที่ถูกลบ"); their memberships and daily logs go with them (schema cascades).
 */
export async function deleteUser(userId: string): Promise<ActionResult> {
  const me = await requireAdmin();
  if (userId === me.id) return { ok: false, error: "ลบบัญชีของตัวเองไม่ได้" };
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { name: true, avatarKey: true } });
  if (!user) return { ok: false, error: "ไม่พบผู้ใช้" };
  await prisma.user.delete({ where: { id: userId } });
  if (user.avatarKey) await removeFiles([user.avatarKey]);
  await logActivity(me.id, "user.deleted", `ลบผู้ใช้ ${user.name}`, "/users");
  done();
  return { ok: true, id: userId };
}

/** ผู้ดูแลหลัก sets or resets someone's login password. */
export async function setPassword(userId: string, password: string): Promise<ActionResult> {
  const me = await requireAdmin();
  if (password.length < 4) return { ok: false, error: "รหัสผ่านอย่างน้อย 4 ตัวอักษร" };
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } });
  if (!user) return { ok: false, error: "ไม่พบผู้ใช้" };
  await prisma.user.update({ where: { id: userId }, data: { passwordHash: await bcrypt.hash(password, 10) } });
  await logActivity(me.id, "user.password", `ตั้งรหัสผ่านใหม่ให้ ${user.name}`, `/users/${userId}`);
  done();
  return { ok: true, id: userId };
}

/** Anyone changes their own password; the current one must be correct. */
export async function changeMyPassword(current: string, next: string): Promise<ActionResult> {
  const me = await requireUser();
  if (!me.passwordHash || !(await bcrypt.compare(current, me.passwordHash))) return { ok: false, error: "รหัสผ่านปัจจุบันไม่ถูกต้อง" };
  if (next.length < 4) return { ok: false, error: "รหัสผ่านใหม่อย่างน้อย 4 ตัวอักษร" };
  if (next.length > 128) return { ok: false, error: "รหัสผ่านยาวเกินไป" };
  if (await bcrypt.compare(next, me.passwordHash)) return { ok: false, error: "รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสเดิม" };
  await prisma.user.update({ where: { id: me.id }, data: { passwordHash: await bcrypt.hash(next, 10) } });
  return { ok: true, id: me.id };
}

/** System role: ผู้ดูแลหลัก (all groups) · ผู้ดูแลย่อย (can create groups) · นิสิต. */
export async function setUserRole(userId: string, next: UserRoleKey): Promise<ActionResult> {
  const me = await requireAdmin();
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return { ok: false, error: "ไม่พบผู้ใช้" };
  const current = userRole(user);
  if (current === next) return { ok: true, id: userId };
  if (userId === me.id) return { ok: false, error: "เปลี่ยนบทบาทของตัวเองไม่ได้ ให้ผู้ดูแลหลักคนอื่นเปลี่ยนให้" };
  if (current === "main" && (await prisma.user.count({ where: { role: "ADMIN" } })) <= 1) {
    return { ok: false, error: "ต้องมีผู้ดูแลหลักอย่างน้อย 1 คน" };
  }
  const dbRole = next === "main" ? "ADMIN" : next === "lead" ? "LEAD" : "MEMBER";
  // Group memberships/roles are kept: a ผู้ดูแลหลัก is in every group anyway, but can still hold a group role.
  await prisma.user.update({ where: { id: userId }, data: { role: dbRole } });
  await logActivity(me.id, "user.role", `เปลี่ยนบทบาท ${user.name} จาก${roleLabel(current)} เป็น${roleLabel(next)}`, `/users/${userId}`);
  done();
  return { ok: true, id: userId };
}

// ---------- Tasks (anyone in the group) ----------

export async function createTask(input: {
  title: string;
  status: string;
  groupId: string | null;
  assigneeId: string | null;
  description?: string | null;
  dueDate?: string | null;
  assigneeIds?: string[];
}): Promise<{ id: string } | undefined> {
  const me = await requireUser();
  await assertGroup(me, input.groupId, canUseBoard);
  await assertGroupOpen(input.groupId);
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
      completedAt: input.status === "DONE" ? new Date() : null,
      position: (last?.position ?? 0) + 1,
      groupId: input.groupId,
      assigneeId: input.assigneeId,
      description: input.description?.trim() || null,
      dueDate: input.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(input.dueDate) ? new Date(input.dueDate) : null,
      createdById: me.id,
      assignees: { connect: (await eligibleAssignees(input.groupId, input.assigneeIds ?? [])).map((id) => ({ id })) },
    },
  });
  await logActivity(me.id, "task.created", `เพิ่มการ์ด ${q(title)}${task.group ? ` ใน ${task.group.name}` : ""}`, groupHref(task.groupId), task.groupId);
  done();
  return { id: task.id };
}

/** Keep only people who may be assigned in this group: its members. */
async function eligibleAssignees(groupId: string | null, ids: string[]) {
  const unique = [...new Set(ids)].filter(Boolean);
  if (!unique.length || !groupId) return [];
  const ok = await prisma.user.findMany({
    where: { id: { in: unique }, memberships: { some: { groupId } } },
    select: { id: true },
  });
  return ok.map((u) => u.id);
}

/** Set a card's ผู้รับผิดชอบ (replaces the list). Anyone in the group can assign. */
export async function setTaskAssignees(taskId: string, userIds: string[]): Promise<ActionResult> {
  const me = await requireUser();
  const task = await prisma.task.findUnique({ where: { id: taskId }, select: { title: true, groupId: true, assignees: { select: { id: true } } } });
  if (!task) return { ok: false, error: "ไม่พบการ์ด" };
  await assertGroup(me, task.groupId, canUseBoard);
  await assertGroupOpen(task.groupId);
  const next = await eligibleAssignees(task.groupId, userIds);
  const before = new Set(task.assignees.map((a) => a.id));
  await prisma.task.update({ where: { id: taskId }, data: { assignees: { set: next.map((id) => ({ id })) } } });
  const added = next.filter((id) => !before.has(id));
  if (added.length) {
    const names = await prisma.user.findMany({ where: { id: { in: added } }, select: { name: true } });
    await logActivity(me.id, "task.assigned", `มอบหมาย ${names.map((n) => n.name).join(", ")} ให้รับผิดชอบการ์ด ${q(task.title)}`, groupHref(task.groupId), task.groupId);
  }
  done();
  return { ok: true, id: taskId };
}

// ---------- Comments (anyone in the card's group) ----------

/** `withFiles`: the client uploads files to this comment right after, so empty text is fine. */
export async function addComment(taskId: string, content: string, withFiles = false): Promise<ActionResult> {
  const me = await requireUser();
  const task = await prisma.task.findUnique({ where: { id: taskId }, select: { title: true, groupId: true } });
  if (!task) return { ok: false, error: "ไม่พบการ์ด" };
  await assertGroup(me, task.groupId, canUseBoard);
  await assertGroupOpen(task.groupId);
  const text = content.trim();
  if (!text && !withFiles) return { ok: false, error: "พิมพ์ความคิดเห็นหรือแนบไฟล์ก่อน" };
  if (text.length > 3000) return { ok: false, error: "ยาวเกิน 3,000 ตัวอักษร" };
  // Only people who can see this board can be mentioned; anything else stays plain "@Name" text.
  const allowed = new Set(await eligibleAssignees(task.groupId, mentionedIds(text)));
  const stored = text.replace(MENTION_RE, (m, name, id) => (allowed.has(id) ? m : `@${name}`));
  const c = await prisma.comment.create({ data: { taskId, userId: me.id, content: stored } });
  const href = taskHref(task.groupId, taskId);
  await logActivity(me.id, "comment.created", `แสดงความคิดเห็นในการ์ด ${q(task.title)}`, href, task.groupId);
  const preview = stripMentions(stored).replace(/\s+/g, " ").trim();
  for (const uid of allowed) {
    if (uid === me.id) continue;
    await notifyUser(
      me.id,
      uid,
      "comment.mention",
      `กล่าวถึงคุณในการ์ด ${q(task.title)}${preview ? `: “${preview.length > 80 ? `${preview.slice(0, 77)}…` : preview}”` : ""}`,
      href,
      task.groupId,
    );
  }
  done();
  return { ok: true, id: c.id };
}

/* ---------- Checklist (tick-box steps in a card) ---------- */

async function checklistTask(taskId: string) {
  const me = await requireUser();
  const groupId = await taskGroup(taskId); // also refuses closed projects
  await assertGroup(me, groupId, canUseBoard);
  return me;
}

async function itemTask(itemId: string) {
  const item = await prisma.checklistItem.findUnique({ where: { id: itemId }, select: { taskId: true } });
  if (!item) throw new Forbidden("ไม่พบรายการ");
  await checklistTask(item.taskId);
  return item.taskId;
}

export async function addChecklistItem(taskId: string, text: string): Promise<ActionResult> {
  await checklistTask(taskId);
  const t = text.trim();
  if (!t) return { ok: false, error: "พิมพ์รายการก่อน" };
  if (t.length > 300) return { ok: false, error: "ยาวเกิน 300 ตัวอักษร" };
  const count = await prisma.checklistItem.count({ where: { taskId } });
  if (count >= 100) return { ok: false, error: "เพิ่มได้สูงสุด 100 รายการ" };
  const last = await prisma.checklistItem.findFirst({ where: { taskId }, orderBy: { position: "desc" }, select: { position: true } });
  const item = await prisma.checklistItem.create({ data: { taskId, text: t, position: (last?.position ?? 0) + 1 } });
  done();
  return { ok: true, id: item.id };
}

export async function setChecklistItem(itemId: string, data: { done?: boolean; text?: string }): Promise<ActionResult> {
  await itemTask(itemId);
  const text = data.text?.trim();
  if (data.text !== undefined && !text) return { ok: false, error: "รายการว่างไม่ได้" };
  if (text && text.length > 300) return { ok: false, error: "ยาวเกิน 300 ตัวอักษร" };
  await prisma.checklistItem.update({ where: { id: itemId }, data: { done: data.done, text } });
  done();
  return { ok: true, id: itemId };
}

export async function deleteChecklistItem(itemId: string) {
  await itemTask(itemId);
  await prisma.checklistItem.delete({ where: { id: itemId } });
  done();
}

/** Delete a comment: its author, or a ผู้ดูแลหลัก. */
export async function deleteComment(id: string) {
  const me = await requireUser();
  const c = await prisma.comment.findUnique({ where: { id }, select: { userId: true, task: { select: { groupId: true } }, attachments: { select: { storageKey: true } } } });
  if (!c) return;
  await assertGroupOpen(c.task.groupId);
  if (c.userId !== me.id && !isMainAdmin(me)) throw new Forbidden("ลบได้เฉพาะความคิดเห็นของตัวเอง");
  await prisma.comment.delete({ where: { id } }); // cascades its attachment rows
  await removeFiles(c.attachments.map((a) => a.storageKey));
  done();
}

/** The card's group, refusing writes when that project is closed. */
async function taskGroup(taskId: string) {
  const t = await prisma.task.findUnique({ where: { id: taskId }, select: { groupId: true } });
  if (!t) throw new Forbidden("ไม่พบการ์ด");
  await assertGroupOpen(t.groupId);
  return t.groupId;
}

export async function moveTask(taskId: string, status: string, position: number) {
  const me = await requireUser();
  await assertGroup(me, await taskGroup(taskId), canUseBoard);
  if (!isStatus(status) || !Number.isFinite(position)) return;
  const before = await prisma.task.findUnique({ where: { id: taskId }, select: { status: true } });
  const completedAt = before?.status === status ? undefined : status === "DONE" ? new Date() : null;
  const task = await prisma.task.update({ where: { id: taskId }, data: { status, position, completedAt }, select: { title: true, groupId: true } });
  // Reordering within a column is noise; only log real status changes.
  if (before && before.status !== status) {
    await logActivity(me.id, "task.moved", `ย้าย ${q(task.title)} จาก ${statusLabel(before.status)} ไป ${statusLabel(status)}`, groupHref(task.groupId), task.groupId);
  }
  done();
}

export async function updateTask(
  taskId: string,
  data: { title: string; description: string | null; assigneeId: string | null; groupId: string | null; dueDate: string | null },
) {
  const me = await requireUser();
  const title = data.title.trim();
  if (!title) return;
  const next = {
    title,
    description: data.description?.trim() || null,
    assigneeId: data.assigneeId,
    groupId: data.groupId,
    dueDate: data.dueDate ? new Date(data.dueDate) : null,
  };
  // Autosave can fire without real edits (opening a card, even in a closed project): nothing to
  // write, nothing to check, no notification.
  const cur = await prisma.task.findUnique({ where: { id: taskId }, select: { title: true, description: true, assigneeId: true, groupId: true, dueDate: true } });
  if (
    cur &&
    cur.title === next.title &&
    (cur.description ?? null) === next.description &&
    cur.assigneeId === next.assigneeId &&
    cur.groupId === next.groupId &&
    (cur.dueDate?.getTime() ?? null) === (next.dueDate?.getTime() ?? null)
  ) {
    return;
  }
  const from = await taskGroup(taskId);
  await assertGroup(me, from, canUseBoard);
  if (data.groupId !== from) {
    await assertGroup(me, data.groupId, canUseBoard); // moving to another group
    await assertGroupOpen(data.groupId);
  }
  const task = await prisma.task.update({ where: { id: taskId }, data: next });
  await logActivity(me.id, "task.updated", `แก้ไขการ์ด ${q(title)}`, groupHref(task.groupId), task.groupId);
  done();
}

export async function deleteTask(taskId: string) {
  const me = await requireUser();
  await assertGroup(me, await taskGroup(taskId), canUseBoard);
  const files = await prisma.attachment.findMany({ where: { taskId }, select: { storageKey: true } });
  const task = await prisma.task.delete({ where: { id: taskId }, select: { title: true, groupId: true } });
  await removeFiles(files.map((f) => f.storageKey));
  await logActivity(me.id, "task.deleted", `ลบการ์ด ${q(task.title)}`, groupHref(task.groupId), task.groupId);
  done();
}

// ---------- Daily (anyone in the group writes their own) ----------

/** Create or update my Daily entry for a group and day (not in the future). Empty content deletes it. */
export async function saveDailyLog(groupId: string, date: string, content: string): Promise<ActionResult> {
  const me = await requireUser();
  await assertGroup(me, groupId, canUseBoard);
  await assertGroupOpen(groupId);
  if (!isDateStr(date)) return { ok: false, error: "วันที่ไม่ถูกต้อง" };
  if (date > todayStr()) return { ok: false, error: "เขียนล่วงหน้าไม่ได้" };
  const text = content.trim();
  if (text.length > 5000) return { ok: false, error: "ยาวเกิน 5,000 ตัวอักษร" };
  const key = { groupId_userId_date: { groupId, userId: me.id, date } };
  if (!text) {
    await prisma.dailyLog.deleteMany({ where: { groupId, userId: me.id, date } });
    done();
    return { ok: true, id: "" };
  }
  const existing = await prisma.dailyLog.findUnique({ where: key, select: { id: true } });
  const log = await prisma.dailyLog.upsert({ where: key, create: { groupId, userId: me.id, date, content: text }, update: { content: text } });
  if (!existing) {
    const group = await prisma.group.findUnique({ where: { id: groupId }, select: { name: true } });
    await logActivity(me.id, "daily.created", `เขียน Daily ของ${thaiDateLabel(date)} ในกลุ่ม ${group?.name ?? ""}`, `/groups/${groupId}?tab=daily&date=${date}`, groupId);
  }
  done();
  return { ok: true, id: log.id };
}

/** Delete a Daily entry: its author, or a ผู้ดูแลหลัก (moderation). */
export async function deleteDailyLog(id: string) {
  const me = await requireUser();
  const log = await prisma.dailyLog.findUnique({ where: { id }, select: { userId: true, groupId: true } });
  if (!log) return;
  await assertGroupOpen(log.groupId);
  if (log.userId !== me.id && !isMainAdmin(me)) throw new Forbidden("ลบได้เฉพาะบันทึกของตัวเอง");
  await prisma.dailyLog.delete({ where: { id } });
  done();
}

// ---------- Announcements ----------

export async function saveAnnouncement(input: { id?: string; title: string; content: string; groupId: string | null; pinned: boolean }): Promise<ActionResult> {
  const me = await requireUser();
  const title = input.title.trim();
  const content = input.content.trim();
  if (!title) return { ok: false, error: "กรุณาใส่หัวข้อ" };
  if (title.length > 200 || content.length > 10000) return { ok: false, error: "ข้อความยาวเกินไป" };
  if (input.groupId && (await prisma.group.findUnique({ where: { id: input.groupId }, select: { closedAt: true } }))?.closedAt) {
    return { ok: false, error: "โปรเจ็คนี้ปิดแล้ว ประกาศในกลุ่มนี้ไม่ได้" };
  }
  if (!(await canPostTo(me, input.groupId))) return { ok: false, error: input.groupId ? "ประกาศในกลุ่มนี้ไม่ได้" : "ประกาศทั้งแล็บได้เฉพาะผู้ดูแลหลัก" };

  if (input.id) {
    const existing = await prisma.announcement.findUnique({ where: { id: input.id } });
    if (!existing) return { ok: false, error: "ไม่พบประกาศ" };
    if (!(await canModerate(me, existing))) return { ok: false, error: "แก้ไขประกาศนี้ไม่ได้" };
    await prisma.announcement.update({ where: { id: input.id }, data: { title, content, groupId: input.groupId, pinned: input.pinned } });
    done();
    return { ok: true, id: input.id };
  }

  const a = await prisma.announcement.create({
    data: { title, content, groupId: input.groupId, pinned: input.pinned, authorId: me.id },
    include: { group: { select: { name: true } } },
  });
  await logActivity(
    me.id,
    a.groupId ? "announcement.group" : "announcement.lab",
    `ประกาศ${a.group ? `ในกลุ่ม ${a.group.name}` : "ทั้งแล็บ"}: ${q(title)}`,
    `/announcements#${a.id}`,
    a.groupId,
  );
  done();
  return { ok: true, id: a.id };
}

export async function deleteAnnouncement(id: string) {
  const me = await requireUser();
  const a = await prisma.announcement.findUnique({ where: { id } });
  if (!a) return;
  if (!(await canModerate(me, a))) throw new Forbidden("ลบประกาศนี้ไม่ได้");
  await prisma.announcement.delete({ where: { id } });
  done();
}

export async function setAnnouncementPinned(id: string, pinned: boolean) {
  const me = await requireUser();
  const a = await prisma.announcement.findUnique({ where: { id } });
  if (!a) return;
  if (!(await canModerate(me, a))) throw new Forbidden("ปักหมุดประกาศนี้ไม่ได้");
  await prisma.announcement.update({ where: { id }, data: { pinned } });
  done();
}

export async function markAnnouncementsRead() {
  const me = await requireUser();
  await prisma.user.update({ where: { id: me.id }, data: { announcementsReadAt: new Date() } });
  done();
}

// ---------- Notifications ----------
export async function markNotificationsRead() {
  const me = await requireUser();
  await prisma.user.update({ where: { id: me.id }, data: { notificationsReadAt: new Date() } });
}

/** Hide everything currently in my bell (only for me; the activity rows are shared). */
export async function clearNotifications() {
  const me = await requireUser();
  const now = new Date();
  await prisma.user.update({ where: { id: me.id }, data: { notificationsReadAt: now, notificationsClearedAt: now } });
}

/* ---------- Personal sidebar order (drag & drop) ---------- */

export type SidebarOrder = { nav?: string[]; groups?: string[] };

export async function saveSidebarOrder(kind: "nav" | "groups", keys: string[]) {
  const me = await requireUser();
  const clean = [...new Set(keys.filter((k) => typeof k === "string" && k.length > 0 && k.length <= 100))].slice(0, 300);
  let current: SidebarOrder = {};
  try {
    current = me.sidebarOrder ? (JSON.parse(me.sidebarOrder) as SidebarOrder) : {};
  } catch {
    current = {};
  }
  await prisma.user.update({ where: { id: me.id }, data: { sidebarOrder: JSON.stringify({ ...current, [kind]: clean }) } });
}
