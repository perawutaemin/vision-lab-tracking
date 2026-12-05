import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { canUseBoard, groupRoleOf, isMainAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/db";
import { groupHref, logActivity, q } from "@/lib/activity";
import { MAX_FILE_BYTES, MAX_FILES_PER_UPLOAD, removeFiles, saveFile } from "@/lib/storage";

// Upload lives in a route handler (not a server action) because server actions cap request bodies at 1 MB.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 });

  const { id } = await params;
  const task = await prisma.task.findUnique({ where: { id }, select: { id: true, title: true, groupId: true } });
  if (!task) return NextResponse.json({ error: "ไม่พบการ์ด" }, { status: 404 });
  const allowed = task.groupId ? canUseBoard(await groupRoleOf(user, task.groupId)) : isMainAdmin(user);
  if (!allowed) return NextResponse.json({ error: "ไม่มีสิทธิ์แนบไฟล์ในการ์ดนี้" }, { status: 403 });
  if (task.groupId && (await prisma.group.findUnique({ where: { id: task.groupId }, select: { closedAt: true } }))?.closedAt) {
    return NextResponse.json({ error: "โปรเจ็คนี้ปิดแล้ว แนบไฟล์ไม่ได้" }, { status: 403 });
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "อ่านไฟล์ที่ส่งมาไม่ได้" }, { status: 400 });
  }
  const files = form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  const commentIdRaw = form.get("commentId");
  let commentId: string | null = null;
  if (typeof commentIdRaw === "string" && commentIdRaw) {
    const c = await prisma.comment.findUnique({ where: { id: commentIdRaw }, select: { taskId: true, userId: true } });
    if (!c || c.taskId !== id || c.userId !== user.id) return NextResponse.json({ error: "แนบไฟล์ในความคิดเห็นนี้ไม่ได้" }, { status: 403 });
    commentId = commentIdRaw;
  }
  if (files.length === 0) return NextResponse.json({ error: "ไม่มีไฟล์" }, { status: 400 });
  if (files.length > MAX_FILES_PER_UPLOAD) return NextResponse.json({ error: `แนบได้ครั้งละไม่เกิน ${MAX_FILES_PER_UPLOAD} ไฟล์` }, { status: 400 });
  const tooBig = files.find((f) => f.size > MAX_FILE_BYTES);
  if (tooBig) return NextResponse.json({ error: `“${tooBig.name}” ใหญ่เกิน 20 MB` }, { status: 413 });

  const saved: string[] = [];
  try {
    for (const file of files) {
      const storageKey = await saveFile(file);
      saved.push(storageKey);
      await prisma.attachment.create({
        data: {
          taskId: id,
          filename: file.name.slice(0, 255) || "file",
          mimeType: file.type || "application/octet-stream",
          size: file.size,
          storageKey,
          uploadedById: user.id,
          commentId,
        },
      });
    }
  } catch (err) {
    await removeFiles(saved);
    await prisma.attachment.deleteMany({ where: { storageKey: { in: saved } } });
    throw err;
  }

  // Files on a comment are covered by the comment's own notification.
  if (!commentId) {
    const what = files.length === 1 ? `ไฟล์ ${q(files[0].name)}` : `${files.length} ไฟล์`;
    await logActivity(user.id, "attachment.added", `แนบ${what} ในการ์ด ${q(task.title)}`, groupHref(task.groupId), task.groupId);
  }
  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true, count: files.length });
}
