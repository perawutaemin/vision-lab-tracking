"use client";

import { useEffect, useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { deleteGroup } from "@/app/actions";

export function DeleteGroupButton({ groupId, groupName, taskCount, memberCount }: { groupId: string; groupName: string; taskCount: number; memberCount: number }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !pending && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, pending]);

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-2 rounded-full border border-red-200 px-4 py-2 text-sm font-medium text-red-600 transition hover:border-red-300 hover:bg-red-50 dark:border-red-500/30 dark:hover:bg-red-500/10"
      >
        <Trash2 size={16} />
        ลบกลุ่ม
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" onClick={() => !pending && setOpen(false)}>
          <div role="alertdialog" aria-labelledby="delete-group-title" className="card w-full max-w-sm p-6 shadow-xl animate-in" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-red-50 text-red-600 dark:bg-red-500/10">
              <Trash2 size={20} />
            </div>
            <h2 id="delete-group-title" className="text-lg font-semibold">ลบกลุ่ม “{groupName}”?</h2>
            <p className="mt-2 text-sm text-neutral-500">
              {taskCount > 0 ? <>งาน <b className="text-neutral-800 dark:text-neutral-200">{taskCount} ชิ้น</b> ในกลุ่มนี้จะถูกลบไปด้วย </> : null}
              {memberCount > 0 ? `สมาชิก ${memberCount} คนจะออกจากกลุ่มนี้ (ยังอยู่ในระบบและกลุ่มอื่นตามเดิม) ` : null}
              การลบนี้ย้อนกลับไม่ได้
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button autoFocus disabled={pending} onClick={() => setOpen(false)} className="btn-ghost">ยกเลิก</button>
              <button
                disabled={pending}
                onClick={() => startTransition(() => deleteGroup(groupId))}
                className="inline-flex items-center gap-2 rounded-full bg-red-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-red-700 disabled:opacity-60"
              >
                <Trash2 size={16} />
                {pending ? "กำลังลบ…" : "ลบกลุ่ม"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
