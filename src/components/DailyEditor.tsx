"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, PenLine, Plus, Trash2 } from "lucide-react";
import { deleteDailyLog, saveDailyLog } from "@/app/actions";

/** My own Daily entry for one group and day. */
export function DailyEditor({ groupId, date, initial }: { groupId: string; date: string; initial: string }) {
  const router = useRouter();
  const [text, setText] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  // Switching day: show that day's entry.
  useEffect(() => {
    setText(initial);
    setEditing(false);
    setError(null);
    setSaved(false);
  }, [initial, date]);

  function save(content: string) {
    setError(null);
    startTransition(async () => {
      const res = await saveDailyLog(groupId, date, content);
      if (!res.ok) return setError(res.error);
      setEditing(false);
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2000);
      router.refresh();
    });
  }

  if (!editing && !initial) {
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-brand-blue/40 bg-brand-blue/[0.03] px-4 py-3 text-sm font-medium text-brand-blue transition hover:border-brand-blue hover:bg-brand-blue/[0.07] dark:text-blue-300"
      >
        <Plus size={18} />
        เขียน Daily
      </button>
    );
  }

  if (!editing && initial) {
    return (
      <div className="flex items-center justify-end gap-1">
        {saved && (
          <span className="mr-auto inline-flex items-center gap-1 text-xs text-emerald-600">
            <Check size={14} /> บันทึกแล้ว
          </span>
        )}
        <button type="button" onClick={() => setEditing(true)} className="btn-ghost h-8 px-3 text-xs">
          <PenLine size={14} /> แก้ไขของฉัน
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) save(text);
      }}
      className="rounded-2xl border border-brand-blue/30 bg-brand-blue/[0.03] p-3"
    >
      <label className="mb-2 block text-sm font-medium">วันนี้ทำอะไรในกลุ่มนี้?</label>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && text.trim()) save(text);
          if (e.key === "Escape") {
            setText(initial);
            setEditing(false);
          }
        }}
        rows={4}
        maxLength={5000}
        placeholder={"เช่น\n• เทรนโมเดล YOLO รอบที่ 3 ได้ mAP 0.72\n• อ่าน paper เรื่อง ...\n• พรุ่งนี้จะ ..."}
        className="input resize-y bg-white leading-relaxed dark:bg-neutral-900"
        autoFocus
      />
      {error && <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>}
      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="text-[11px] text-neutral-400">⌘/Ctrl + Enter บันทึก · Esc ปิด</span>
        <div className="flex gap-2">
          {initial && (
            <button type="button" disabled={pending} onClick={() => save("")} className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10">
              <Trash2 size={13} /> ลบ
            </button>
          )}
          <button type="button" disabled={pending} onClick={() => { setText(initial); setEditing(false); setError(null); }} className="btn-ghost h-8 px-3 text-xs">
            ยกเลิก
          </button>
          <button disabled={pending || !text.trim() || text.trim() === initial} className="btn h-8 px-4 text-xs">
            {pending ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
            บันทึก
          </button>
        </div>
      </div>
    </form>
  );
}

/** ผู้ดูแลหลัก removing someone else's entry. */
export function DeleteDailyButton({ id }: { id: string }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [pending, startTransition] = useTransition();
  return confirm ? (
    <span className="inline-flex items-center gap-1 text-xs">
      <button
        type="button"
        disabled={pending}
        onClick={() => startTransition(async () => { await deleteDailyLog(id); router.refresh(); })}
        className="rounded-full bg-red-600 px-2.5 py-1 font-medium text-white hover:bg-red-700"
      >
        {pending ? "กำลังลบ…" : "ยืนยันลบ"}
      </button>
      <button type="button" onClick={() => setConfirm(false)} className="rounded-full px-2 py-1 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800">
        ยกเลิก
      </button>
    </span>
  ) : (
    <button type="button" onClick={() => setConfirm(true)} title="ลบบันทึกนี้" className="rounded-lg p-1.5 text-neutral-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10">
      <Trash2 size={14} />
    </button>
  );
}
