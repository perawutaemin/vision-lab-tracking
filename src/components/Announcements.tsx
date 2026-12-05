"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Megaphone, MoreHorizontal, Pencil, Pin, PinOff, Plus, Trash2 } from "lucide-react";
import { deleteAnnouncement, markAnnouncementsRead, saveAnnouncement, setAnnouncementPinned } from "@/app/actions";
import { groupColor } from "@/lib/ui";
import { Field, Modal } from "./Modal";
import { Select } from "./Select";

type GroupOpt = { id: string; name: string; color: string };
export type AnnouncementDraft = { id?: string; title: string; content: string; groupId: string | null; pinned: boolean };

const LAB = "__lab__";

function AnnouncementDialog({
  open,
  onClose,
  canLab,
  groups,
  initial,
}: {
  open: boolean;
  onClose: () => void;
  canLab: boolean;
  groups: GroupOpt[];
  initial?: AnnouncementDraft;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [content, setContent] = useState(initial?.content ?? "");
  const [target, setTarget] = useState(initial ? (initial.groupId ?? LAB) : canLab ? LAB : (groups[0]?.id ?? ""));
  const [pinned, setPinned] = useState(initial?.pinned ?? false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const contentRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 420)}px`;
  }, [content, open]);

  function submit() {
    if (!title.trim()) return setError("กรุณาใส่หัวข้อ");
    if (!content.trim()) return setError("กรุณาใส่เนื้อหา");
    if (!target) return setError("เลือกว่าจะประกาศถึงใคร");
    setError(null);
    startTransition(async () => {
      const res = await saveAnnouncement({ id: initial?.id, title, content, groupId: target === LAB ? null : target, pinned });
      if (!res.ok) return setError(res.error);
      onClose();
      router.refresh();
    });
  }

  const options = [
    ...(canLab ? [{ value: LAB, label: "ทั้งแล็บ (ทุกคน)", dot: "bg-brand-navy" }] : []),
    ...groups.map((g) => ({ value: g.id, label: g.name, dot: groupColor(g.color).dot })),
  ];

  return (
    <Modal open={open} onClose={onClose} locked={pending} wide title={initial?.id ? "แก้ไขประกาศ" : "ประกาศใหม่"} icon={<Megaphone size={20} />}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Field label="ประกาศถึง" required>
          <Select value={target} onChange={setTarget} options={options} placeholder="เลือกกลุ่ม" searchable={options.length > 7} />
        </Field>
        <Field label="หัวข้อ" required>
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder="เช่น ประชุมแล็บวันจันทร์ 10:00" className="input h-10 text-base font-medium" />
        </Field>
        <Field label="เนื้อหา" required>
          <textarea
            ref={contentRef}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") submit();
            }}
            rows={5}
            maxLength={10000}
            placeholder={"รายละเอียด วันเวลา สถานที่ ลิงก์ที่เกี่ยวข้อง…"}
            className="input resize-none leading-relaxed"
          />
        </Field>
        <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-neutral-200 px-3 py-2.5 text-sm transition hover:bg-neutral-50 dark:border-neutral-700 dark:hover:bg-neutral-800/50">
          <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} className="h-4 w-4 accent-brand-blue" />
          <Pin size={15} className="text-neutral-500" />
          <span className="flex-1">
            ปักหมุด
            <span className="block text-xs text-neutral-500">อยู่บนสุดของหน้าประกาศ และขึ้นที่ Dashboard</span>
          </span>
        </label>

        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>}

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} disabled={pending} className="btn-ghost">ยกเลิก</button>
          <button disabled={pending} className="btn">
            {pending ? <Loader2 size={16} className="animate-spin" /> : <Megaphone size={16} />}
            {initial?.id ? "บันทึก" : "ประกาศ"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/** "＋ ประกาศใหม่" button + dialog. */
export function NewAnnouncementButton({ canLab, groups }: { canLab: boolean; groups: GroupOpt[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} className="btn">
        <Plus size={16} /> ประกาศใหม่
      </button>
      {open && <AnnouncementDialog open onClose={() => setOpen(false)} canLab={canLab} groups={groups} />}
    </>
  );
}

/** ••• menu on an announcement: pin/unpin, edit, delete. */
export function AnnouncementMenu({ announcement, canLab, groups }: { announcement: AnnouncementDraft & { id: string }; canLab: boolean; groups: GroupOpt[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, startTransition] = useTransition();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) {
        setOpen(false);
        setConfirmDelete(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const item = "flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm transition hover:bg-neutral-100 dark:hover:bg-neutral-800";

  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-label="จัดการประกาศ" className="rounded-lg p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 dark:hover:bg-neutral-800 dark:hover:text-neutral-200">
        {pending ? <Loader2 size={16} className="animate-spin" /> : <MoreHorizontal size={16} />}
      </button>
      {open && (
        <div className="absolute right-0 top-full z-20 mt-1 w-48 rounded-xl border border-neutral-200 bg-white p-1 shadow-lg animate-in dark:border-neutral-700 dark:bg-neutral-900">
          <button
            type="button"
            className={item}
            onClick={() => {
              setOpen(false);
              startTransition(async () => {
                await setAnnouncementPinned(announcement.id, !announcement.pinned);
                router.refresh();
              });
            }}
          >
            {announcement.pinned ? <PinOff size={15} /> : <Pin size={15} />}
            {announcement.pinned ? "เลิกปักหมุด" : "ปักหมุด"}
          </button>
          <button type="button" className={item} onClick={() => { setOpen(false); setEditing(true); }}>
            <Pencil size={15} /> แก้ไข
          </button>
          {confirmDelete ? (
            <button
              type="button"
              className="flex w-full items-center gap-2 rounded-lg bg-red-600 px-3 py-2 text-sm font-medium text-white hover:bg-red-700"
              onClick={() => {
                setOpen(false);
                startTransition(async () => {
                  await deleteAnnouncement(announcement.id);
                  router.refresh();
                });
              }}
            >
              <Trash2 size={15} /> ยืนยันลบ
            </button>
          ) : (
            <button type="button" className={`${item} text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10`} onClick={() => setConfirmDelete(true)}>
              <Trash2 size={15} /> ลบ
            </button>
          )}
        </div>
      )}
      {editing && <AnnouncementDialog open onClose={() => setEditing(false)} canLab={canLab} groups={groups} initial={announcement} />}
    </div>
  );
}

/**
 * Opening the page counts as reading everything on it. No refresh here, so the "ใหม่" markers stay
 * visible while the page is open; the sidebar badge clears on the next navigation.
 */
export function MarkAnnouncementsRead({ unread }: { unread: number }) {
  useEffect(() => {
    if (unread > 0) void markAnnouncementsRead();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
