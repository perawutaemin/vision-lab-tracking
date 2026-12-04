import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { readStoredFile } from "@/lib/storage";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ key: string }> }) {
  if (!(await getCurrentUser())) return new NextResponse("Unauthorized", { status: 401 });
  const { key } = await params;
  // Only serve keys that are someone's current avatar (not arbitrary stored files).
  const owner = await prisma.user.findUnique({ where: { avatarKey: key }, select: { id: true } });
  if (!owner) return new NextResponse("Not found", { status: 404 });
  try {
    const body = await readStoredFile(key);
    return new NextResponse(new Uint8Array(body), {
      headers: {
        "Content-Type": "image/jpeg",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, max-age=31536000, immutable",
      },
    });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
