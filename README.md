# Vision Lab Tracking

ระบบติดตามสมาชิก กลุ่มวิจัย และงานของแล็บ สำหรับอาจารย์ (Admin) · UI เรียบง่ายสไตล์ ChatGPT

## ฟีเจอร์ (MVP)

- **Login เฉพาะอาจารย์** — มีแค่บัญชี Admin ที่เข้าสู่ระบบได้ (สมาชิกเป็นข้อมูลในระบบ ยังไม่มีการ login)
- **ภาพรวม** — จำนวนสมาชิก กลุ่ม งานที่กำลังทำ/เสร็จแล้ว และความคืบหน้าของแต่ละกลุ่ม
- **ผู้ใช้** — ค้นหาตามชื่อ/อีเมล/รหัสนิสิต กรองตามกลุ่ม เพิ่มผู้ใช้ และหน้ารายละเอียดรายคน (กลุ่ม เพื่อนร่วมกลุ่ม งานที่รับผิดชอบ ย้ายกลุ่ม)
- **กลุ่ม** — ดูว่ากลุ่มไหนมีใครบ้าง สร้าง/ลบกลุ่ม เพิ่ม/นำสมาชิกออก
- **กระดานงานแบบ Trello** — 4 คอลัมน์ To Do → Doing → Review → Done ลากการ์ดเพื่อย้าย (มือถือ: กดค้างแล้วลาก) คลิกการ์ดเพื่อแก้ไขรายละเอียด ผู้รับผิดชอบ และกำหนดส่ง มีทั้งกระดานรวมและกระดานของแต่ละกลุ่ม
- รองรับมือถือ และ Dark mode ตามการตั้งค่าเครื่อง

## Tech stack

Next.js 15 (App Router, Server Actions) · React 19 · Tailwind CSS · Prisma + SQLite · JWT session (jose, httpOnly cookie) · bcrypt

## เริ่มใช้งาน

```bash
npm install
cp .env.example .env        # แล้วตั้ง AUTH_SECRET ใหม่: openssl rand -base64 32
npm run setup               # สร้างฐานข้อมูล + บัญชี Admin + ข้อมูลตัวอย่าง
npm run dev                 # http://localhost:3000
```

เข้าสู่ระบบด้วย `admin` / `admin` (ตั้งใน `ADMIN_USERNAME` / `ADMIN_PASSWORD` ของ `.env` แล้วรัน `npm run db:seed` เพื่ออัปเดต) — **เปลี่ยนรหัสผ่านก่อนเปิดให้คนอื่นเข้าถึง**

| คำสั่ง | ใช้ทำอะไร |
|---|---|
| `npm run dev` | รันโหมดพัฒนา |
| `npm run build && npm start` | รันโหมด production |
| `npm run setup` | สร้างตาราง + seed ข้อมูล |
| `npm run db:studio` | เปิด Prisma Studio ดู/แก้ข้อมูล |

## โครงสร้าง

```
prisma/
  schema.prisma        # User, Group, Task
  seed.ts              # Admin + ข้อมูลตัวอย่าง
src/
  middleware.ts        # กันทุกหน้าที่ยังไม่ login
  lib/                 # db, session (JWT), auth (requireAdmin), ui constants
  components/          # Sidebar, KanbanBoard, Avatar, ...
  app/
    login/             # หน้า login + action
    actions.ts         # Server actions (ทุกตัวเรียก requireAdmin)
    (app)/             # หน้าที่ต้อง login: ภาพรวม, board, groups, users
```

## ความปลอดภัย

- Session เป็น JWT ลงนามด้วย `AUTH_SECRET` เก็บใน httpOnly cookie
- ตรวจสิทธิ์ 2 ชั้น: middleware และ `requireAdmin()` ในทุกหน้าและทุก server action (เช็ก role จากฐานข้อมูลทุกครั้ง)

## แผนต่อไป

- ให้นิสิต login และเห็นเฉพาะงานของตัวเอง
- คอมเมนต์ในการ์ด, แนบไฟล์, แจ้งเตือนเมื่อใกล้กำหนดส่ง
- เปลี่ยนเป็น PostgreSQL เมื่อ deploy จริง
