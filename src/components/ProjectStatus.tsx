"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Loader2, Lock, LockOpen } from "lucide-react";
import { closeProject, reopenProject } from "@/app/actions";
import { Modal } from "./Modal";

/** "ปิดโปรเจ็ค" button with a summary popup (warns about unfinished cards). */
export function CloseProjectButton({ groupId, groupName, total, done }: { groupId: string; groupName: string; total: number; done: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const left = total - done;

  return (
    <>
      <button onClick={() => setOpen(true)} className="btn-ghost">
        <CheckCircle2 size={16} /> ปิดโปรเจ็ค
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        locked={pending}
        title={`ปิดโปรเจ็ค “${groupName}”?`}
        description="ใช้เมื่องานในโปรเจ็คนี้เสร็จแล้ว โปรเจ็คจะถูกเก็บไว้ดูย้อนหลัง"
        icon={<Lock size={20} />}
      >
        <div className="space-y-2 rounded-2xl border border-neutral-200 bg-neutral-50 p-4 text-sm dark:border-neutral-700 dark:bg-neutral-800/50">
          <p className="flex items-center justify-between">
            <span className="text-neutral-500">งานที่เสร็จแล้ว</span>
            <span className="font-semibold tabular-nums">
              {done} / {total}
            </span>
          </p>
          <div className="h-1.5 rounded-full bg-neutral-200 dark:bg-neutral-700">
            <div className="h-1.5 rounded-full bg-emerald-500" style={{ width: `${total ? (done / total) * 100 : 100}%` }} />
          </div>
          {left > 0 && (
            <p className="flex items-start gap-1.5 pt-1 text-amber-800 dark:text-amber-300">
              <AlertCircle size={15} className="mt-0.5 shrink-0" />
              ยังมีงานที่ไม่เสร็จ {left} ชิ้น
            </p>
          )}
        </div>
        <ul className="mt-3 space-y-1 text-xs text-neutral-500">
          <li>• ทุกคนยังเปิดดูกระดานงาน Daily ไฟล์ และความคิดเห็นได้</li>
          <li>• แต่จะเพิ่ม แก้ไข ย้าย หรือลบอะไรไม่ได้ และเพิ่มสมาชิกไม่ได้</li>
          <li>• เปิดโปรเจ็คอีกครั้งได้ภายหลัง</li>
        </ul>
        {error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={() => setOpen(false)} disabled={pending} className="btn-ghost">ยกเลิก</button>
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const res = await closeProject(groupId);
                if (!res.ok) return setError(res.error);
                setOpen(false);
                router.refresh();
              })
            }
            className="btn"
          >
            {pending ? <Loader2 size={16} className="animate-spin" /> : <Lock size={16} />}
            ปิดโปรเจ็ค
          </button>
        </div>
      </Modal>
    </>
  );
}

/** Banner on a closed project, with "เปิดโปรเจ็คอีกครั้ง" for those allowed. */
export function ClosedBanner({ groupId, closedAt, closedBy, canReopen }: { groupId: string; closedAt: string; closedBy: string | null; canReopen: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const when = new Date(closedAt).toLocaleDateString("th-TH", { day: "numeric", month: "long", year: "numeric" });
  return (
    <div className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl border border-neutral-200 bg-neutral-100 px-4 py-3 dark:border-neutral-700 dark:bg-neutral-800/60">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-neutral-600 dark:bg-neutral-900 dark:text-neutral-300">
        <Lock size={17} />
      </span>
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-semibold">โปรเจ็คนี้ปิดแล้ว</p>
        <p className="text-xs text-neutral-500">
          เมื่อ {when}
          {closedBy && ` โดย ${closedBy}`} · ดูย้อนหลังได้อย่างเดียว
        </p>
      </div>
      {canReopen && (
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              await reopenProject(groupId);
              router.refresh();
            })
          }
          className="btn-ghost bg-white dark:bg-neutral-900"
        >
          {pending ? <Loader2 size={16} className="animate-spin" /> : <LockOpen size={16} />}
          เปิดโปรเจ็คอีกครั้ง
        </button>
      )}
    </div>
  );
}
