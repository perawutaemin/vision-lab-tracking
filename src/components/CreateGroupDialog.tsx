"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Check, UsersRound } from "lucide-react";
import { createGroup } from "@/app/actions";
import { GROUP_COLORS } from "@/lib/ui";
import { MemberPicker, type Candidate } from "./MemberPicker";
import { Field, Modal } from "./Modal";

export function CreateGroupDialog({ open, onClose, candidates = [] }: { open: boolean; onClose: () => void; candidates?: Candidate[] }) {
  const router = useRouter();
  const [color, setColor] = useState("blue");
  const [error, setError] = useState<string | null>(null);
  const [members, setMembers] = useState<string[]>([]);
  const moving = candidates.filter((c) => members.includes(c.id) && c.groupName);
  const [pending, startTransition] = useTransition();

  function close() {
    setError(null);
    setColor("blue");
    setMembers([]);
    onClose();
  }

  return (
    <Modal wide open={open} onClose={close} locked={pending} title="สร้างกลุ่มใหม่" description="แต่ละกลุ่มจะมีกระดานงานและรายชื่อสมาชิกของตัวเอง" icon={<UsersRound size={20} />}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const formData = new FormData(e.currentTarget);
          startTransition(async () => {
            formData.set("color", color);
            members.forEach((id) => formData.append("memberIds", id));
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

        {candidates.length > 0 && (
          <div>
            <span className="mb-1.5 flex items-baseline justify-between text-sm font-medium">
              สมาชิก
              <span className="text-xs font-normal text-neutral-400">{members.length > 0 ? `เลือกแล้ว ${members.length} คน` : "ไม่บังคับ · เพิ่มทีหลังได้"}</span>
            </span>
            <MemberPicker candidates={candidates} selected={members} onChange={setMembers} />
            {moving.length > 0 && (
              <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
                <AlertCircle size={14} className="mt-px shrink-0" />
                <span>
                  {moving.map((c) => `${c.name} (${c.groupName})`).join(", ")} อยู่กลุ่มอื่นอยู่แล้ว จะถูกย้ายมากลุ่มนี้
                  {moving.length > 0 && " และสิทธิ์ผู้ดูแลย่อยของกลุ่มเดิม (ถ้ามี) จะหายไป"}
                </span>
              </p>
            )}
          </div>
        )}

        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>}

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={close} disabled={pending} className="btn-ghost">ยกเลิก</button>
          <button disabled={pending} className="btn">
            {pending ? "กำลังสร้าง…" : members.length > 0 ? `สร้างกลุ่ม · ${members.length} คน` : "สร้างกลุ่ม"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/** Button + dialog, for server-rendered pages. */
export function CreateGroupButton({ candidates }: { candidates: Candidate[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} className="btn">
        <span className="text-base leading-none">＋</span> สร้างกลุ่มใหม่
      </button>
      <CreateGroupDialog open={open} onClose={() => setOpen(false)} candidates={candidates} />
    </>
  );
}
