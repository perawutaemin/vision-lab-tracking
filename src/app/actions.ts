"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { SESSION_COOKIE } from "@/lib/session";
import { GROUP_COLORS, isStatus } from "@/lib/ui";

const str = (v: FormDataEntryValue | null) => (typeof v === "string" ? v.trim() : "");
const optional = (v: FormDataEntryValue | null) => str(v) || null;

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}

// ---------- Groups ----------
export async function createGroup(formData: FormData) {
  await requireAdmin();
  const name = str(formData.get("name"));
  if (!name) return;
  const color = str(formData.get("color"));
  await prisma.group.create({
    data: { name, description: optional(formData.get("description")), color: color in GROUP_COLORS ? color : "blue" },
  });
  revalidatePath("/", "layout");
}

export async function deleteGroup(groupId: string) {
  await requireAdmin();
  await prisma.group.delete({ where: { id: groupId } });
  revalidatePath("/", "layout");
  redirect("/groups");
}

// ---------- Users ----------
export async function createUser(formData: FormData) {
  await requireAdmin();
  const name = str(formData.get("name"));
  const email = str(formData.get("email")).toLowerCase();
  if (!name || !email) return;
  if (await prisma.user.findUnique({ where: { email } })) return;
  await prisma.user.create({
    data: { name, email, studentId: optional(formData.get("studentId")), groupId: optional(formData.get("groupId")) },
  });
  revalidatePath("/", "layout");
}

export async function setUserGroup(userId: string, groupId: string | null) {
  await requireAdmin();
  await prisma.user.update({ where: { id: userId }, data: { groupId } });
  revalidatePath("/", "layout");
}

// ---------- Tasks ----------
export async function createTask(input: { title: string; status: string; groupId: string | null; assigneeId: string | null }) {
  await requireAdmin();
  const title = input.title.trim();
  if (!title || !isStatus(input.status)) return;
  const last = await prisma.task.findFirst({
    where: { status: input.status, groupId: input.groupId ?? undefined },
    orderBy: { position: "desc" },
  });
  await prisma.task.create({
    data: {
      title,
      status: input.status,
      position: (last?.position ?? 0) + 1,
      groupId: input.groupId,
      assigneeId: input.assigneeId,
    },
  });
  revalidatePath("/", "layout");
}

export async function moveTask(taskId: string, status: string, position: number) {
  await requireAdmin();
  if (!isStatus(status) || !Number.isFinite(position)) return;
  await prisma.task.update({ where: { id: taskId }, data: { status, position } });
  revalidatePath("/", "layout");
}

export async function updateTask(
  taskId: string,
  data: { title: string; description: string | null; assigneeId: string | null; groupId: string | null; dueDate: string | null },
) {
  await requireAdmin();
  const title = data.title.trim();
  if (!title) return;
  await prisma.task.update({
    where: { id: taskId },
    data: {
      title,
      description: data.description?.trim() || null,
      assigneeId: data.assigneeId,
      groupId: data.groupId,
      dueDate: data.dueDate ? new Date(data.dueDate) : null,
    },
  });
  revalidatePath("/", "layout");
}

export async function deleteTask(taskId: string) {
  await requireAdmin();
  await prisma.task.delete({ where: { id: taskId } });
  revalidatePath("/", "layout");
}
