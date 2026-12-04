/**
 * Give demo accounts a login password so each role can be tried locally.
 *   DEMO_PASSWORD   password to set (required)
 *   DEMO_USERS      comma-separated usernames (default: somchai,somying)
 * Run: npm run demo:logins
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const password = process.env.DEMO_PASSWORD;
  if (!password || password.length < 4) throw new Error("Set DEMO_PASSWORD (at least 4 characters) in .env");
  const usernames = (process.env.DEMO_USERS ?? "somchai,somying").split(",").map((u) => u.trim()).filter(Boolean);
  const hash = await bcrypt.hash(password, 10);
  for (const username of usernames) {
    const user = await prisma.user.findUnique({
      where: { username },
      include: { memberships: { include: { group: { select: { name: true } } } } },
    });
    if (!user) {
      console.log(`- ${username}: not found, skipped`);
      continue;
    }
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash: hash } });
    const groups = user.memberships.map((m) => `${m.group.name} (${m.role})`).join(", ") || "no groups";
    console.log(`- ${username}: role ${user.role} · ${groups}`);
  }
}

main().finally(() => prisma.$disconnect());
