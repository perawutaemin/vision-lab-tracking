"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { UserPlus } from "lucide-react";
import { createUser } from "@/app/actions";
import { groupColor } from "@/lib/ui";
import { Field, Modal } from "./Modal";
import { Select } from "./Select";

export function AddUserButton({ groups }: { groups: { id: string; name: string; color: string }[] }) {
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
      <Modal open={open} onClose={close} locked={pending} title="เพิ่มผู้ใช้" description="เพิ่มนิสิตหรือนักวิจัยเข้าแล็บ" icon={<UserPlus size={20} />}>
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
          <Field label="ชื่อ-นามสกุล">
            <input name="name" required maxLength={120} placeholder="เช่น สมชาย ใจดี" className="input h-10" />
          </Field>
          <Field label="อีเมล">
            <input name="email" type="email" required placeholder="name@example.com" className="input h-10" />
          </Field>
          <Field label="รหัสนิสิต" hint="ไม่บังคับ">
            <input name="studentId" inputMode="numeric" maxLength={20} placeholder="เช่น 66010001" className="input h-10" />
          </Field>
          <div>
            <span className="mb-1.5 flex items-baseline justify-between text-sm font-medium">
              กลุ่ม <span className="text-xs font-normal text-neutral-400">ไม่บังคับ</span>
            </span>
            <Select
              name="groupId"
              size="lg"
              placeholder="เลือกกลุ่ม"
              options={[{ value: "", label: "ยังไม่ระบุกลุ่ม" }, ...groups.map((g) => ({ value: g.id, label: g.name, dot: groupColor(g.color).dot }))]}
            />
          </div>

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
