import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { groupHref, logActivity, q } from "@/lib/activity";
import { INLINE_IMAGE_TYPES, readStoredFile, removeFiles } from "@/lib/storage";

async function authorized() {
  const user = await getCurrentUser();
  return user?.role === "ADMIN" ? user : null;
}

function contentDisposition(type: "inline" | "attachment", filename: string) {
  const ascii = filename.replace(/[^\x20-\x7e]|["\\]/g, "_");
  return `${type}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await authorized())) return new NextResponse("Unauthorized", { status: 401 });
  const { id } = await params;
  const attachment = await prisma.attachment.findUnique({ where: { id } });
  if (!attachment) return new NextResponse("Not found", { status: 404 });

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
  const me = await authorized();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const attachment = await prisma.attachment.findUnique({ where: { id }, include: { task: { select: { title: true, groupId: true } } } });
  if (!attachment) return NextResponse.json({ error: "Not found" }, { status: 404 });
  await prisma.attachment.delete({ where: { id } });
  await removeFiles([attachment.storageKey]);
  await logActivity(me.id, "attachment.deleted", `ลบไฟล์ ${q(attachment.filename)} จากการ์ด ${q(attachment.task.title)}`, groupHref(attachment.task.groupId));
  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true });
}
