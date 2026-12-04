import { prisma } from "./db";
import { STATUSES } from "./ui";

/** Record an activity for the notification bell. Never throws: logging must not break the action itself. */
export async function logActivity(actorId: string, action: string, text: string, href: string | null = null) {
  try {
    await prisma.activity.create({ data: { actorId, action, text, href } });
  } catch (err) {
    console.error("logActivity failed", err);
  }
}

export const q = (s: string) => `“${s.length > 60 ? `${s.slice(0, 57)}…` : s}”`;
export const statusLabel = (key: string) => STATUSES.find((s) => s.key === key)?.label ?? key;
export const groupHref = (groupId: string | null | undefined) => (groupId ? `/groups/${groupId}` : null);
