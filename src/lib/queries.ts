import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import type { BoardTask } from "@/components/KanbanBoard";

export async function getBoardData(where: Prisma.TaskWhereInput = {}) {
  const [tasks, members, groups] = await Promise.all([
    prisma.task.findMany({
      where,
      orderBy: { position: "asc" },
      include: {
        group: { select: { id: true, name: true, color: true } },
        assignee: { select: { id: true, name: true } },
        createdBy: { select: { id: true, name: true, avatarKey: true } },
        assignees: { select: { id: true, name: true, avatarKey: true }, orderBy: { name: "asc" } },
        checklist: { orderBy: { position: "asc" }, select: { id: true, text: true, done: true } },
        comments: {
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            content: true,
            createdAt: true,
            user: { select: { id: true, name: true, avatarKey: true } },
            attachments: { orderBy: { createdAt: "asc" }, select: { id: true, filename: true, mimeType: true, size: true } },
          },
        },
        attachments: {
          where: { commentId: null }, // comment files are shown inside their comment
          orderBy: { createdAt: "asc" },
          select: { id: true, filename: true, mimeType: true, size: true, createdAt: true, uploadedBy: { select: { name: true } } },
        },
      },
    }),
    // People who can be assigned on this board: the group's members and the ผู้ดูแลหลัก.
    prisma.user.findMany({
      where: typeof where.groupId === "string" ? { OR: [{ role: "ADMIN" }, { memberships: { some: { groupId: where.groupId } } }] } : { role: { not: "ADMIN" } },
      select: { id: true, name: true, avatarKey: true },
      orderBy: { name: "asc" },
    }),
    prisma.group.findMany({ select: { id: true, name: true, color: true }, orderBy: { name: "asc" } }),
  ]);
  const boardTasks: BoardTask[] = tasks.map((t) => ({
    ...t,
    dueDate: t.dueDate?.toISOString() ?? null,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
    attachments: t.attachments.map((a) => ({ ...a, createdAt: a.createdAt.toISOString(), uploadedBy: a.uploadedBy?.name ?? null })),
    comments: t.comments.map((c) => ({ ...c, createdAt: c.createdAt.toISOString() })),
  }));
  return { tasks: boardTasks, members, groups };
}
