"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { UserPlus } from "lucide-react";
import { createUser } from "@/app/actions";
import { Field, Modal } from "./Modal";

export function AddUserButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function close() {
    setError(null);
    setOpen(false);
  }

  return (
    <>
      <button onClick={() => setOpen(true)} className="btn">
        <UserPlus size={16} /> เพิ่มผู้ใช้
      </button>
      <Modal open={open} onClose={close} locked={pending} title="เพิ่มผู้ใช้" description="เพิ่มนิสิตหรือนักวิจัยเข้าแล็บ · เพิ่มเข้ากลุ่มได้ทีหลัง" icon={<UserPlus size={20} />}>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const formData = new FormData(e.currentTarget);
            startTransition(async () => {
              const res = await createUser(formData);
              if (!res.ok) return setError(res.error);
              close();
              router.refresh();
            });
          }}
        >
          <Field label="ชื่อ-นามสกุล" required>
            <input name="name" required maxLength={120} placeholder="เช่น สมชาย ใจดี" className="input h-10" />
          </Field>
          <Field label="Username" hint="a-z 0-9 . _ - @ · 3–64 ตัว" required>
            <input
              name="username"
              required
              minLength={3}
              maxLength={64}
              pattern="[A-Za-z0-9._@\-]{3,64}"
              title="ใช้ได้เฉพาะ a-z, 0-9, จุด, ขีดกลาง, ขีดล่าง, @ (3–64 ตัว)"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              autoComplete="off"
              placeholder="เช่น somchai.j"
              className="input h-10 lowercase"
            />
          </Field>
          <Field label="รหัสนิสิต" required>
            <input name="studentId" required inputMode="numeric" maxLength={20} placeholder="เช่น 66010001" className="input h-10" />
          </Field>
          <Field label="รหัสผ่าน" hint="ใช้เข้าสู่ระบบ" required>
            <input name="password" type="password" required minLength={4} autoComplete="new-password" placeholder="อย่างน้อย 4 ตัวอักษร" className="input h-10" />
          </Field>

          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={close} disabled={pending} className="btn-ghost">ยกเลิก</button>
            <button disabled={pending} className="btn">{pending ? "กำลังเพิ่ม…" : "เพิ่มผู้ใช้"}</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
