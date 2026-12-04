import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const email = (process.env.ADMIN_USERNAME ?? "admin").toLowerCase(); // login username
  const password = process.env.ADMIN_PASSWORD ?? "admin";
  const name = process.env.ADMIN_NAME ?? "อาจารย์ที่ปรึกษา";

  const passwordHash = await bcrypt.hash(password, 10);
  await prisma.user.deleteMany({ where: { role: "ADMIN", NOT: { email } } }); // drop admins from older usernames
  await prisma.user.upsert({
    where: { email },
    update: { role: "ADMIN", passwordHash, name },
    create: { email, name, role: "ADMIN", passwordHash },
  });

  if ((await prisma.group.count()) > 0) {
    console.log("Sample data already exists, skipped.");
    return;
  }

  const groups = await Promise.all(
    [
      { name: "Object Detection", description: "ตรวจจับวัตถุในภาพและวิดีโอ", color: "blue" },
      { name: "Medical Imaging", description: "วิเคราะห์ภาพทางการแพทย์", color: "emerald" },
      { name: "Video Analytics", description: "ติดตามและวิเคราะห์พฤติกรรมในวิดีโอ", color: "violet" },
    ].map((data) => prisma.group.create({ data })),
  );

  const members = [
    ["สมชาย ใจดี", "somchai", 0],
    ["สมหญิง รักเรียน", "somying", 0],
    ["ธนา วิทยากร", "thana", 1],
    ["มานี มีสุข", "manee", 1],
    ["ปิติ พากเพียร", "piti", 2],
    ["ชูใจ ใฝ่รู้", "chujai", 2],
  ] as const;

  const users = await Promise.all(
    members.map(([n, handle, g], i) =>
      prisma.user.create({
        data: { name: n, email: `${handle}@visionlab.local`, studentId: `6600${100 + i}`, memberships: { create: { groupId: groups[g].id } } },
      }),
    ),
  );

  const tasks: [string, string, number, number][] = [
    ["รวบรวม dataset ภาพถนน", "DONE", 0, 0],
    ["เทรน YOLO baseline", "DOING", 0, 1],
    ["เขียน related work", "TODO", 0, 0],
    ["Preprocess ภาพ X-ray", "DOING", 1, 2],
    ["ทดลอง U-Net segmentation", "TODO", 1, 3],
    ["ส่ง abstract conference", "REVIEW", 1, 2],
    ["ติดตั้งกล้องเก็บข้อมูล", "DONE", 2, 4],
    ["ทำ tracking ด้วย DeepSORT", "DOING", 2, 5],
  ];
  await Promise.all(
    tasks.map(([title, status, g, u], i) =>
      prisma.task.create({ data: { title, status, position: i, groupId: groups[g].id, assigneeId: users[u].id } }),
    ),
  );
  console.log(`Seeded admin (${email}), ${groups.length} groups, ${users.length} members, ${tasks.length} tasks.`);
}

main().finally(() => prisma.$disconnect());
