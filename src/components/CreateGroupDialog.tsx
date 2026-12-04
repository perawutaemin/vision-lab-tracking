"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, UsersRound } from "lucide-react";
import { createGroup } from "@/app/actions";
import { GROUP_COLORS } from "@/lib/ui";
import { Field, Modal } from "./Modal";

export function CreateGroupDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [color, setColor] = useState("blue");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function close() {
    setError(null);
    setColor("blue");
    onClose();
  }

  return (
    <Modal open={open} onClose={close} locked={pending} title="สร้างกลุ่มใหม่" description="แต่ละกลุ่มจะมีกระดานงานและรายชื่อสมาชิกของตัวเอง" icon={<UsersRound size={20} />}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const formData = new FormData(e.currentTarget);
          startTransition(async () => {
            formData.set("color", color);
            const res = await createGroup(formData);
            if (!res.ok) return setError(res.error);
            close();
            router.push(`/groups/${res.id}`);
          });
        }}
      >
        <Field label="ชื่อกลุ่ม">
          <input name="name" required maxLength={80} placeholder="เช่น Object Detection" className="input h-10" />
        </Field>
        <Field label="คำอธิบาย" hint="ไม่บังคับ">
          <textarea name="description" rows={2} maxLength={300} placeholder="กลุ่มนี้ทำอะไร" className="input resize-none" />
        </Field>
        <Field label="สีของกลุ่ม">
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="สีของกลุ่ม">
            {Object.entries(GROUP_COLORS).map(([key, c]) => (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={color === key}
                aria-label={c.label}
                title={c.label}
                onClick={() => setColor(key)}
                className={`flex h-9 w-9 items-center justify-center rounded-full text-white transition ${c.dot} ${
                  color === key ? "ring-2 ring-neutral-900 ring-offset-2 dark:ring-white dark:ring-offset-neutral-900" : "hover:scale-110"
                }`}
              >
                {color === key && <Check size={16} strokeWidth={3} />}
              </button>
            ))}
          </div>
        </Field>

        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>}

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={close} disabled={pending} className="btn-ghost">ยกเลิก</button>
          <button disabled={pending} className="btn">{pending ? "กำลังสร้าง…" : "สร้างกลุ่ม"}</button>
        </div>
      </form>
    </Modal>
  );
}

/** Button + dialog, for server-rendered pages. */
export function CreateGroupButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} className="btn">
        <span className="text-base leading-none">＋</span> สร้างกลุ่มใหม่
      </button>
      <CreateGroupDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}
