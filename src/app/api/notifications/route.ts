import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getNotifications } from "@/lib/notifications";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json(await getNotifications(user.id), { headers: { "Cache-Control": "no-store" } });
}
