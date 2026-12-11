"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { deleteUser } from "@/app/actions";
import { ConfirmDialog } from "./ConfirmDialog";

/** ผู้ดูแลหลัก deletes an account (not their own). `redirectTo` is used from the user's own page. */
export function DeleteUserButton({ user, compact, redirectTo }: { user: { id: string; name: string; username: string }; compact?: boolean; redirectTo?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <>
      <button
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
        className={`${compact ? "btn-ghost h-9 shrink-0 px-2.5 text-sm" : "btn-ghost"} text-red-600 hover:text-red-700 dark:text-red-400`}
        title={compact ? `ลบผู้ใช้ ${user.name}` : undefined}
        aria-label={compact ? `ลบผู้ใช้ ${user.name}` : undefined}
      >
        <Trash2 size={16} />
        {!compact && "ลบผู้ใช้"}
      </button>
      <ConfirmDialog
        open={open}
        onClose={() => setOpen(false)}
        title={`ลบผู้ใช้ ${user.name}?`}
        confirmLabel="ลบผู้ใช้"
        onConfirm={async () => {
          const res = await deleteUser(user.id);
          if (!res.ok) {
            setError(res.error);
            throw new Error(res.error); // keep the dialog open
          }
          if (redirectTo) router.push(redirectTo);
          else router.refresh();
        }}
      >
        <p className="font-medium">{user.username}</p>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-neutral-600 dark:text-neutral-400">
          <li>เข้าสู่ระบบด้วยบัญชีนี้ไม่ได้อีก และออกจากทุกกลุ่ม</li>
          <li>บันทึกประจำวัน (daily) ของคนนี้จะถูกลบด้วย</li>
          <li>การ์ด คอมเมนต์ และไฟล์ที่เคยทำไว้ยังอยู่ แสดงเป็น “ผู้ใช้ที่ถูกลบ”</li>
        </ul>
        {error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>}
      </ConfirmDialog>
    </>
  );
}
