/**
 * Demo data for the "Daily" tab: puts 10 students in a group and has them write Daily entries
 * for today plus some recent weekdays. Never overwrites an existing entry.
 *
 *   npm run demo:daily -- "<group name>"           add demo data
 *   npm run demo:daily -- "<group name>" --remove  remove demo students and their entries
 *
 * New demo students have usernames starting with "demo." and no password (they can't log in).
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const TZ = "Asia/Bangkok";
const dayStr = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

const EXISTING = ["chujai", "somying", "manee", "piti", "somchai"];
const NEW_STUDENTS = [
  { username: "demo.kittipong", name: "กิตติพงษ์ ศรีสุข", studentId: "66010011" },
  { username: "demo.nattaya", name: "ณัฐธยา แก้วมณี", studentId: "66010012" },
  { username: "demo.pornchai", name: "พรชัย ทองดี", studentId: "66010013" },
  { username: "demo.wanida", name: "วนิดา สายสุวรรณ", studentId: "66010014" },
  { username: "demo.anan", name: "อนันต์ มั่นคง", studentId: "66010015" },
];

const TODAY_NOTES = [
  "• เทรน YOLOv8 บน dataset ถนนรอบที่ 3 ได้ mAP@0.5 = 0.74 (เพิ่มจาก 0.69)\n• ปรับ learning rate schedule เป็น cosine\n• พรุ่งนี้จะลอง augment แบบ mosaic",
  "• Label ภาพเพิ่ม 320 ภาพ (รวม 2,150 ภาพ)\n• เจอภาพเบลอประมาณ 40 ภาพ แยกไว้ในโฟลเดอร์ rejected",
  "• อ่าน paper DETR และ RT-DETR สรุปข้อดีข้อเสียลง Notion แล้ว\n• คิดว่า RT-DETR น่าจะเร็วพอสำหรับงาน real-time ของเรา",
  "• แก้บั๊ก dataloader ที่ทำให้ bounding box เพี้ยนตอน resize\n• เขียน unit test ให้ฟังก์ชัน letterbox",
  "• ทดลอง U-Net กับภาพ X-ray ได้ Dice 0.81\n• ยังมีปัญหา class imbalance จะลอง focal loss",
  "• ติดตั้งกล้องตัวที่ 2 ที่ห้องแล็บ เก็บวิดีโอทดสอบ 30 นาที\n• sync เวลาของกล้องทั้งสองตัวแล้ว",
  "• รัน DeepSORT บนวิดีโอทดสอบ ID switch ยังเยอะตอนคนเดินสวนกัน\n• จะลองเปลี่ยนเป็น ByteTrack",
  "• เขียน related work ได้ 2 หน้า\n• ส่ง draft ให้รุ่นพี่ช่วยอ่านแล้ว",
  "• Export โมเดลเป็น ONNX และลองรันบน Jetson Nano ได้ 18 FPS\n• ต้อง quantize เป็น INT8 เพิ่ม",
  "• ทำสไลด์ progress report สำหรับประชุมวันจันทร์\n• สรุปผลการทดลอง 3 แบบเป็นตาราง",
];

const PAST_NOTES = [
  "ประชุมกลุ่ม แบ่งงานสัปดาห์นี้",
  "ทำความสะอาด dataset ลบภาพซ้ำออก 85 ภาพ",
  "ลองปรับ hyperparameter ยังไม่ดีขึ้น",
  "อ่าน paper เกี่ยวกับ data augmentation",
  "เตรียม environment บน server ใหม่ ติดตั้ง CUDA 12 แล้ว",
  "รันการทดลอง baseline ใหม่ทั้งหมดเพื่อเทียบผล",
  "แก้ไขรูปภาพใน paper ตามที่อาจารย์แนะนำ",
  "เก็บข้อมูลภาพเพิ่มที่ลานจอดรถ",
];

async function main() {
  const [groupName, flag] = process.argv.slice(2);
  if (!groupName) throw new Error('Usage: npm run demo:daily -- "<group name>" [--remove]');
  const group = await prisma.group.findFirst({ where: { name: groupName } });
  if (!group) throw new Error(`Group "${groupName}" not found`);

  if (flag === "--remove") {
    const demo = await prisma.user.findMany({ where: { username: { startsWith: "demo." } }, select: { id: true } });
    const r1 = await prisma.dailyLog.deleteMany({ where: { groupId: group.id, content: { in: [...TODAY_NOTES, ...PAST_NOTES] } } });
    const r2 = await prisma.user.deleteMany({ where: { id: { in: demo.map((d) => d.id) } } }); // cascades their memberships
    console.log(`Removed ${r1.count} demo Daily entries and ${r2.count} demo students.`);
    return;
  }

  // 1) Students: existing demo accounts + new demo.* accounts
  const students = [];
  for (const username of EXISTING) {
    const u = await prisma.user.findUnique({ where: { username } });
    if (u && u.role !== "ADMIN") students.push(u);
  }
  for (const s of NEW_STUDENTS) {
    const u = await prisma.user.upsert({ where: { username: s.username }, update: {}, create: { ...s, role: "MEMBER" } });
    students.push(u);
  }

  // 2) Make sure they're in the group (keep existing roles)
  let joined = 0;
  for (const u of students) {
    const m = await prisma.membership.findUnique({ where: { userId_groupId: { userId: u.id, groupId: group.id } } });
    if (!m) {
      await prisma.membership.create({ data: { userId: u.id, groupId: group.id, role: "MEMBER" } });
      joined++;
    }
  }

  // 3) Daily entries: everyone today; a varying subset on the last 6 weekdays. Skip existing entries.
  const days: string[] = [];
  for (let back = 1; days.length < 6 && back < 14; back++) {
    const d = new Date(Date.now() - back * 86_400_000);
    const wd = new Date(dayStr(d)).getUTCDay();
    if (wd !== 0 && wd !== 6) days.push(dayStr(d));
  }
  const today = dayStr(new Date());
  let created = 0;
  const write = async (userId: string, date: string, content: string, at: Date) => {
    const exists = await prisma.dailyLog.findUnique({ where: { groupId_userId_date: { groupId: group.id, userId, date } } });
    if (exists) return;
    await prisma.dailyLog.create({ data: { groupId: group.id, userId, date, content, createdAt: at, updatedAt: at } });
    created++;
  };
  // Today: spread over the last ~40 minutes so times are never in the future.
  for (const [i, u] of students.entries()) {
    await write(u.id, today, TODAY_NOTES[i % TODAY_NOTES.length], new Date(Date.now() - (students.length - i) * 4 * 60_000));
  }
  for (const [di, date] of days.entries()) {
    for (const [i, u] of students.entries()) {
      if ((i + di) % 3 === 0 && di > 0) continue; // not everyone writes every day
      await write(u.id, date, PAST_NOTES[(i + di) % PAST_NOTES.length], new Date(`${date}T${16 + (i % 4)}:${String(5 + i * 5).padStart(2, "0")}:00+07:00`));
    }
  }

  console.log(`Group "${group.name}": ${students.length} students (${joined} newly added), ${created} Daily entries created (today ${today}).`);
}

main().finally(() => prisma.$disconnect());
