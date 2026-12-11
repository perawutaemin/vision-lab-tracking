// Runs on every container start, after `prisma migrate deploy`.
// Creates the first ผู้ดูแลหลัก from ADMIN_* env vars ONLY when there is no admin yet;
// it never changes an existing account or password.
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

try {
  const admins = await prisma.user.count({ where: { role: "ADMIN" } });
  if (admins > 0) {
    console.log(`[bootstrap] ${admins} admin account(s) exist, nothing to do.`);
  } else {
    const username = (process.env.ADMIN_USERNAME ?? "").trim().toLowerCase();
    const password = process.env.ADMIN_PASSWORD ?? "";
    const name = (process.env.ADMIN_NAME ?? "ผู้ดูแลหลัก").trim();
    if (!username || password.length < 8 || password === "admin") {
      console.error("[bootstrap] No admin yet: set ADMIN_USERNAME and a strong ADMIN_PASSWORD (8+ chars) in .env");
      process.exit(1);
    }
    await prisma.user.create({ data: { username, name, role: "ADMIN", passwordHash: await bcrypt.hash(password, 10) } });
    console.log(`[bootstrap] Created admin "${username}".`);
  }
} finally {
  await prisma.$disconnect();
}
