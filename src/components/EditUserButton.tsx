"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";
import { updateUser } from "@/app/actions";
import { Field, Modal } from "./Modal";

type EditableUser = { id: string; name: string; username: string; studentId: string | null };

/** ผู้ดูแลหลัก fixes someone's name, username or student ID. */
export function EditUserButton({ user, compact }: { user: EditableUser; compact?: boolean }) {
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
      <button
        onClick={() => setOpen(true)}
        className={compact ? "btn-ghost h-9 shrink-0 px-2.5 text-sm" : "btn-ghost"}
        title={compact ? `แก้ไขข้อมูล ${user.name}` : undefined}
      >
        <Pencil size={16} />
        <span className={compact ? "hidden sm:inline" : undefined}>แก้ไข</span>
      </button>
      <Modal open={open} onClose={close} locked={pending} title="แก้ไขข้อมูลผู้ใช้" description={user.name} icon={<Pencil size={20} />}>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const formData = new FormData(e.currentTarget);
            startTransition(async () => {
              const res = await updateUser(user.id, formData);
              if (!res.ok) return setError(res.error);
              close();
              router.refresh();
            });
          }}
        >
          <Field label="ชื่อ-นามสกุล" required>
            <input name="name" required maxLength={120} defaultValue={user.name} className="input h-10" />
          </Field>
          <Field label="Username" hint="a-z 0-9 . _ - @ · 3–64 ตัว · ใช้ตอนเข้าสู่ระบบ" required>
            <input
              name="username"
              required
              minLength={3}
              maxLength={64}
              pattern="[A-Za-z0-9._@\-]{3,64}"
              title="ใช้ได้เฉพาะ a-z, 0-9, จุด, ขีดกลาง, ขีดล่าง, @ (3–64 ตัว)"
              defaultValue={user.username}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              autoComplete="off"
              className="input h-10 lowercase"
            />
          </Field>
          <Field label="รหัสนิสิต" hint="เว้นว่างได้ถ้าไม่ใช่นิสิต">
            <input name="studentId" inputMode="numeric" maxLength={20} defaultValue={user.studentId ?? ""} className="input h-10" />
          </Field>

          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={close} disabled={pending} className="btn-ghost">ยกเลิก</button>
            <button disabled={pending} className="btn">{pending ? "กำลังบันทึก…" : "บันทึก"}</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
