import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { canUseBoard, groupRoleOf, isMainAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/db";
import { groupHref, logActivity, q } from "@/lib/activity";
import { INLINE_IMAGE_TYPES, readStoredFile, removeFiles } from "@/lib/storage";

/** Signed in and allowed to use the board of the attachment's group. */
async function authorizedFor(taskGroupId: string | null) {
  const user = await getCurrentUser();
  if (!user) return null;
  const ok = taskGroupId ? canUseBoard(await groupRoleOf(user, taskGroupId)) : isMainAdmin(user);
  return ok ? user : null;
}

function contentDisposition(type: "inline" | "attachment", filename: string) {
  const ascii = filename.replace(/[^\x20-\x7e]|["\\]/g, "_");
  return `${type}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const attachment = await prisma.attachment.findUnique({ where: { id }, include: { task: { select: { groupId: true } } } });
  if (!attachment) return new NextResponse("Not found", { status: 404 });
  if (!(await authorizedFor(attachment.task.groupId))) return new NextResponse("Forbidden", { status: 403 });

  let body: Buffer;
  try {
    body = await readStoredFile(attachment.storageKey);
  } catch {
    return new NextResponse("File missing", { status: 404 });
  }

  const inline = INLINE_IMAGE_TYPES.has(attachment.mimeType) && req.nextUrl.searchParams.get("download") === null;
  return new NextResponse(new Uint8Array(body), {
    headers: {
      "Content-Type": inline ? attachment.mimeType : "application/octet-stream",
      "Content-Length": String(body.length),
      "Content-Disposition": contentDisposition(inline ? "inline" : "attachment", attachment.filename),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=3600",
    },
  });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const attachment = await prisma.attachment.findUnique({ where: { id }, include: { task: { select: { title: true, groupId: true } } } });
  if (!attachment) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const me = await authorizedFor(attachment.task.groupId);
  if (!me) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (attachment.task.groupId && (await prisma.group.findUnique({ where: { id: attachment.task.groupId }, select: { closedAt: true } }))?.closedAt) {
    return NextResponse.json({ error: "โปรเจ็คนี้ปิดแล้ว ลบไฟล์ไม่ได้" }, { status: 403 });
  }
  await prisma.attachment.delete({ where: { id } });
  await removeFiles([attachment.storageKey]);
  await logActivity(me.id, "attachment.deleted", `ลบไฟล์ ${q(attachment.filename)} จากการ์ด ${q(attachment.task.title)}`, groupHref(attachment.task.groupId), attachment.task.groupId);
  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true });
}
