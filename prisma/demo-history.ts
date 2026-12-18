// LOCAL TESTING ONLY: adds ~12 weeks of backdated cards so the dashboard charts have data.
//   npm run demo:history            add (skips if already added)
//   npm run demo:history -- --remove
// Refuses to run against anything but a database on this machine.
import { PrismaClient } from "@prisma/client";

const url = process.env.DATABASE_URL ?? "";
if (!/@(localhost|127\.0\.0\.1)[:/]/.test(url)) {
  console.error("demo:history only runs against a local database (localhost / 127.0.0.1).");
  process.exit(1);
}

const prisma = new PrismaClient();
const TAG = "[hist] ";
const DAY = 86_400_000;
const TITLES = [
  "อ่าน paper DETR", "เทรน YOLOv8 รอบใหม่", "ทำ data augmentation", "เขียน related work", "label ภาพเพิ่ม 300 ภาพ",
  "ทดลอง learning rate", "ทำสไลด์ progress", "แก้ dataloader", "ประเมิน mAP บน val set", "สรุปผลการทดลอง",
  "เตรียม dataset ภาพ MRI", "ลอง backbone ResNet-50", "เขียน methodology", "ทำ confusion matrix", "ปรับ anchor boxes",
  "รีวิวโค้ดของเพื่อน", "ทำ ablation study", "อัปเดต README", "ส่ง abstract", "ซ้อมนำเสนอ",
];

// Small deterministic RNG so reruns look the same.
let seed = 42;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];

async function main() {
  if (process.argv.includes("--remove")) {
    const { count } = await prisma.task.deleteMany({ where: { title: { startsWith: TAG } } });
    console.log(`Removed ${count} demo history cards.`);
    return;
  }
  if (await prisma.task.count({ where: { title: { startsWith: TAG } } })) {
    console.log("Demo history already added (use --remove first).");
    return;
  }
  const admin = await prisma.user.findFirst({ where: { role: "ADMIN" } });
  const groups = await prisma.group.findMany({ where: { closedAt: null }, include: { memberships: { select: { userId: true } } } });
  const now = Date.now();
  let made = 0;
  for (let i = 0; i < 70; i++) {
    const g = pick(groups);
    const people = g.memberships.map((m) => m.userId);
    if (!people.length) continue;
    const created = new Date(now - Math.floor(rnd() * 84 * DAY));
    const age = (now - created.getTime()) / DAY;
    // Older cards are more likely to be finished.
    const doneChance = Math.min(0.9, age / 40);
    const status = rnd() < doneChance ? "DONE" : pick(["TODO", "DOING", "DOING", "REVIEW"]);
    const completedAt = status === "DONE" ? new Date(Math.min(now, created.getTime() + (1 + rnd() * 12) * DAY)) : null;
    const due = rnd() < 0.7 ? new Date(Date.UTC(created.getUTCFullYear(), created.getUTCMonth(), created.getUTCDate() + 3 + Math.floor(rnd() * 18))) : null;
    const assignees = new Set([pick(people)]);
    if (rnd() < 0.3) assignees.add(pick(people));
    if (admin && rnd() < 0.35) assignees.add(admin.id);
    await prisma.task.create({
      data: {
        title: TAG + pick(TITLES),
        status,
        position: 1000 + i,
        groupId: g.id,
        createdById: pick(people),
        createdAt: created,
        completedAt,
        dueDate: due,
        assignees: { connect: [...assignees].map((id) => ({ id })) },
      },
    });
    made++;
  }
  console.log(`Added ${made} demo history cards (titles start with "${TAG.trim()}").`);
}

main().finally(() => prisma.$disconnect());
