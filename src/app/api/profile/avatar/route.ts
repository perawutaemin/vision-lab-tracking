import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { removeFiles, saveFile } from "@/lib/storage";

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

/** The client crops/resizes to a square JPEG before upload; we only accept real JPEG bytes. */
async function isJpeg(file: File) {
  const head = new Uint8Array(await file.slice(0, 3).arrayBuffer());
  return head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 });

  let file: FormDataEntryValue | null;
  try {
    file = (await req.formData()).get("avatar");
  } catch {
    return NextResponse.json({ error: "อ่านไฟล์ไม่ได้" }, { status: 400 });
  }
  if (!(file instanceof File) || file.size === 0) return NextResponse.json({ error: "ไม่มีไฟล์รูป" }, { status: 400 });
  if (file.size > MAX_AVATAR_BYTES) return NextResponse.json({ error: "รูปใหญ่เกิน 5 MB" }, { status: 413 });
  if (!(await isJpeg(file))) return NextResponse.json({ error: "รองรับเฉพาะไฟล์รูปภาพ" }, { status: 415 });

  const key = await saveFile(file);
  await prisma.user.update({ where: { id: user.id }, data: { avatarKey: key } });
  if (user.avatarKey) await removeFiles([user.avatarKey]);
  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true, avatarKey: key });
}

export async function DELETE() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
  if (user.avatarKey) {
    await prisma.user.update({ where: { id: user.id }, data: { avatarKey: null } });
    await removeFiles([user.avatarKey]);
  }
  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true });
}
