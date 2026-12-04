import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "./db";
import { SESSION_COOKIE, verifySession } from "./session";

export async function getCurrentUser() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const session = await verifySession(token);
  if (!session) return null;
  return prisma.user.findUnique({ where: { id: session.userId } });
}

/** Every protected page and server action must call this; middleware alone is not enough. */
export async function requireAdmin() {
  const user = await getCurrentUser();
  // Go through /logout (not /login) so a stale-but-validly-signed cookie is cleared;
  // otherwise middleware would bounce /login back to / forever.
  if (!user || user.role !== "ADMIN") redirect("/logout");
  return user;
}
