"use client";

import { useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { Modal } from "./Modal";

/**
 * Standard "are you sure?" popup for deletes. `onConfirm` may be async; the dialog stays open
 * (and locked) until it finishes, then closes. If it throws, the dialog stays open.
 */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "ลบ",
  children,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  description?: string;
  confirmLabel?: string;
  /** Optional preview of what's being deleted. */
  children?: React.ReactNode;
}) {
  const [busy, setBusy] = useState(false);

  async function confirm() {
    setBusy(true);
    try {
      await onConfirm();
      onClose();
    } catch {
      // onConfirm threw to say "failed"; it shows its own message, so just stay open.
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal danger open={open} onClose={onClose} locked={busy} title={title} description={description ?? "การลบนี้ย้อนกลับไม่ได้"} icon={<Trash2 size={20} />}>
      {children && <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-3 text-sm dark:border-neutral-700 dark:bg-neutral-800/50">{children}</div>}
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" onClick={onClose} disabled={busy} className="btn-ghost">
          ยกเลิก
        </button>
        <button
          type="button"
          onClick={confirm}
          disabled={busy}
          autoFocus
          className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-red-700 disabled:opacity-60"
        >
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
          {busy ? "กำลังลบ…" : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
