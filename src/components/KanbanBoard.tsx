"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { createTask, deleteTask, moveTask, updateTask } from "@/app/actions";
import { STATUSES, avatarUrl, groupColor, type StatusKey } from "@/lib/ui";
import { CalendarDays, CircleDot, Clock, Loader2, MessageSquare, UserCheck, MoreHorizontal, Paperclip, Plus, Trash2, UploadCloud, User, Users, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { addComment, setTaskAssignees } from "@/app/actions";
import { AssigneePicker, type Person } from "./AssigneePicker";
import { Attachments, attachmentUrl, formatBytes, isPreviewableImage, type AttachmentInfo } from "./Attachments";
import { Comments, type CommentInfo } from "./Comments";
import { Checklist, ChecklistProgress, type ChecklistItemInfo } from "./Checklist";
import { dueLabel, dueTone } from "@/lib/due";
import { Avatar } from "./Avatar";
import { ConfirmDialog } from "./ConfirmDialog";
import { Modal } from "./Modal";
import { Select, type SelectOption } from "./Select";

export type BoardTask = {
  id: string;
  title: string;
  description: string | null;
  status: string;
  position: number;
  dueDate: string | null;
  groupId: string | null;
  assigneeId: string | null;
  group: { id: string; name: string; color: string } | null;
  assignee: { id: string; name: string } | null;
  createdBy: { id: string; name: string; avatarKey: string | null } | null;
  createdAt: string;
  updatedAt: string;
  attachments: AttachmentInfo[];
  comments: CommentInfo[];
  assignees: { id: string; name: string; avatarKey: string | null }[];
  checklist: ChecklistItemInfo[];
};
export type BoardMe = { id: string; name: string; avatarKey: string | null; isAdmin: boolean };
type Option = { id: string; name: string; color?: string; avatarKey?: string | null };

type Props = {
  tasks: BoardTask[];
  members: Option[];
  groups: Option[];
  /** When set, the board is locked to this group. */
  groupId?: string;
  me: BoardMe;
  /** Closed project: view only (no add/drag/edit). */
  readOnly?: boolean;
  /** Open this card's panel on load (links from notifications, งานของฉัน, search). */
  openTaskId?: string;
};

type DragState = {
  id: string;
  x: number;
  y: number;
  offsetX: number;
  offsetY: number;
  width: number;
  status: StatusKey | null;
  beforeId: string | null;
};

export function KanbanBoard({ tasks: initial, groups, groupId, me, members, readOnly = false, openTaskId }: Props) {
  const [tasks, setTasks] = useState(initial);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [editingId, setEditingId] = useState<string | null>(openTaskId ?? null);
  const [addingIn, setAddingIn] = useState<StatusKey | null>(null);
  const editing = editingId ? (tasks.find((t) => t.id === editingId) ?? null) : null;
  const [, startTransition] = useTransition();
  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;
  const suppressClick = useRef(false);
  const router = useRouter();

  useEffect(() => setTasks(initial), [initial]);
  // Following another ?task= link while already on this board.
  useEffect(() => {
    if (openTaskId) setEditingId(openTaskId);
  }, [openTaskId]);

  function closePeek() {
    setEditingId(null);
    // Drop ?task= through the router, so a reload doesn't reopen the panel and following the same
    // link again (search, notification) counts as a new value.
    const url = new URL(window.location.href);
    if (url.searchParams.has("task")) {
      url.searchParams.delete("task");
      router.replace(url.pathname + url.search, { scroll: false });
    }
  }

  const column = (list: BoardTask[], status: string) =>
    list.filter((t) => t.status === status).sort((a, b) => a.position - b.position);

  function commit(id: string, status: StatusKey, beforeId: string | null) {
    const col = column(tasksRef.current, status).filter((t) => t.id !== id);
    const idx = beforeId ? col.findIndex((t) => t.id === beforeId) : col.length;
    const at = idx < 0 ? col.length : idx;
    const prev = col[at - 1]?.position;
    const next = col[at]?.position;
    const position =
      prev === undefined && next === undefined ? 1 : prev === undefined ? next! - 1 : next === undefined ? prev + 1 : (prev + next) / 2;
    const current = tasksRef.current.find((t) => t.id === id);
    if (current && current.status === status && current.position === position) return;
    setTasks((ts) => ts.map((t) => (t.id === id ? { ...t, status, position } : t)));
    startTransition(() => moveTask(id, status, position));
  }

  /** Change status from the card panel: put it at the end of the target column. */
  function setStatus(id: string, status: StatusKey) {
    const col = column(tasksRef.current, status).filter((t) => t.id !== id);
    const position = (col[col.length - 1]?.position ?? 0) + 1;
    setTasks((ts) => ts.map((t) => (t.id === id ? { ...t, status, position } : t)));
    startTransition(() => moveTask(id, status, position));
  }

  /** Pointer-based drag: mouse drags after 5px, touch drags after a 250ms long-press (so normal scrolling still works). */
  function onPointerDown(e: React.PointerEvent<HTMLElement>, task: BoardTask) {
    if (e.button !== 0 || readOnly) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const isTouch = e.pointerType === "touch";
    let state: DragState | null = null;
    let armed = !isTouch;
    let moved = false;
    const holdTimer = isTouch ? window.setTimeout(() => { armed = true; begin(startX, startY); }, 250) : 0;

    function hitTest(x: number, y: number): Pick<DragState, "status" | "beforeId"> {
      const el = document.elementFromPoint(x, y);
      const colEl = el?.closest<HTMLElement>("[data-col]");
      if (!colEl) return { status: null, beforeId: null };
      const status = colEl.dataset.col as StatusKey;
      const cards = [...colEl.querySelectorAll<HTMLElement>("[data-card]")].filter((c) => c.dataset.card !== task.id);
      const before = cards.find((c) => {
        const r = c.getBoundingClientRect();
        return y < r.top + r.height / 2;
      });
      return { status, beforeId: before?.dataset.card ?? null };
    }

    function begin(x: number, y: number) {
      state = { id: task.id, x, y, offsetX: startX - rect.left, offsetY: startY - rect.top, width: rect.width, ...hitTest(x, y) };
      setDrag(state);
      if (isTouch) navigator.vibrate?.(10);
    }

    function onMove(ev: PointerEvent) {
      const dist = Math.hypot(ev.clientX - startX, ev.clientY - startY);
      if (!state) {
        if (dist > 5) moved = true;
        if (!armed) {
          if (moved) cleanup(); // touch moved before long-press: it's a scroll
          return;
        }
        if (dist <= 5) return;
        begin(ev.clientX, ev.clientY);
      }
      state = { ...state!, x: ev.clientX, y: ev.clientY, ...hitTest(ev.clientX, ev.clientY) };
      setDrag(state);
    }

    function onUp() {
      const s = state;
      cleanup();
      if (s) {
        // The click that follows a drag must not open the dialog; reset afterwards in case it lands elsewhere.
        suppressClick.current = true;
        window.setTimeout(() => (suppressClick.current = false), 0);
        if (s.status) commit(s.id, s.status, s.beforeId);
      }
    }

    function blockScroll(ev: TouchEvent) {
      if (state) ev.preventDefault();
    }

    function cleanup() {
      window.clearTimeout(holdTimer);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", cleanup);
      window.removeEventListener("touchmove", blockScroll);
      state = null;
      setDrag(null);
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", cleanup);
    window.addEventListener("touchmove", blockScroll, { passive: false });
  }

  const dragged = drag ? tasks.find((t) => t.id === drag.id) : null;

  return (
    <>
      <div className={`-mx-4 flex gap-4 overflow-x-auto px-4 pb-4 md:mx-0 md:px-0 ${drag ? "cursor-grabbing select-none" : ""}`}>
        {STATUSES.map((s) => {
          const items = column(tasks, s.key);
          const isOver = drag?.status === s.key;
          const indicator = <div className="h-0.5 rounded-full bg-blue-500" />;
          return (
            <section
              key={s.key}
              data-col={s.key}
              className={`flex w-72 shrink-0 flex-col rounded-2xl bg-neutral-100 p-2 transition xl:w-0 xl:min-w-0 xl:flex-1 dark:bg-neutral-800/50 ${
                isOver ? "ring-2 ring-blue-400/60" : ""
              }`}
            >
              <header className="group/col flex items-center gap-2 px-2 py-2">
                <span className={`h-2 w-2 rounded-full ${s.dot}`} />
                <h2 className="text-sm font-medium">{s.label}</h2>
                <span className="text-xs text-neutral-500">{items.length}</span>
                {!readOnly && <button
                  type="button"
                  onClick={() => setAddingIn(s.key)}
                  aria-label={`เพิ่มการ์ดใน ${s.label}`}
                  title="เพิ่มการ์ด"
                  className="ml-auto rounded-md p-1 text-neutral-400 opacity-0 transition hover:bg-neutral-200 hover:text-neutral-700 focus:opacity-100 group-hover/col:opacity-100 dark:hover:bg-neutral-700 dark:hover:text-neutral-200"
                >
                  <Plus size={15} />
                </button>}
              </header>

              <div className="flex min-h-12 flex-col gap-2">
                {items.map((t) => (
                  <div key={t.id} className="flex flex-col gap-2">
                    {isOver && drag?.beforeId === t.id && indicator}
                    <article
                      data-card={t.id}
                      role="button"
                      tabIndex={0}
                      onPointerDown={(e) => onPointerDown(e, t)}
                      onClick={() => {
                        if (suppressClick.current) suppressClick.current = false;
                        else setEditingId(t.id);
                      }}
                      onKeyDown={(e) => e.key === "Enter" && setEditingId(t.id)}
                      className={`cursor-pointer rounded-xl border border-neutral-200 bg-white p-3 shadow-sm transition hover:border-neutral-300 dark:border-neutral-700 dark:bg-neutral-900 dark:hover:border-neutral-600 ${
                        drag?.id === t.id ? "opacity-30" : ""
                      }`}
                    >
                      <CardBody task={t} showGroup={!groupId} />
                    </article>
                  </div>
                ))}
                {isOver && drag?.beforeId === null && indicator}
              </div>

              {!readOnly && <AddCard
                status={s.key}
                groupId={groupId}
                groups={groups}
                people={members}
                open={addingIn === s.key}
                onOpenChange={(o) => setAddingIn(o ? s.key : null)}
              />}
            </section>
          );
        })}
      </div>

      {drag && dragged && (
        <div
          className="pointer-events-none fixed left-0 top-0 z-50 rotate-2 rounded-xl border border-neutral-300 bg-white p-3 shadow-2xl dark:border-neutral-600 dark:bg-neutral-900"
          style={{ width: drag.width, transform: `translate(${drag.x - drag.offsetX}px, ${drag.y - drag.offsetY}px) rotate(2deg)` }}
        >
          <CardBody task={dragged} showGroup={!groupId} />
        </div>
      )}

      {editing && (
        <TaskPeek key={editing.id} task={editing} me={me} people={members} readOnly={readOnly} onStatusChange={(st) => setStatus(editing.id, st)} onClose={closePeek} />
      )}
    </>
  );
}

function CardBody({ task: t, showGroup }: { task: BoardTask; showGroup: boolean }) {
  const cover = t.attachments.find(isPreviewableImage);
  const fileCount = t.attachments.length;
  const commentCount = t.comments.length;
  return (
    <>
      {cover && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={attachmentUrl(cover.id)}
          alt=""
          draggable={false}
          loading="lazy"
          className="-mx-3 -mt-3 mb-3 h-32 w-[calc(100%+1.5rem)] max-w-none rounded-t-xl object-cover"
        />
      )}
      {showGroup && t.group && (
        <span className={`mb-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${groupColor(t.group.color).chip}`}>
          {t.group.name}
        </span>
      )}
      <p className="text-sm leading-snug">{t.title}</p>
      {(t.createdBy || t.assignees.length > 0 || t.dueDate || fileCount > 0 || commentCount > 0 || t.checklist.length > 0) && (
        <div className="mt-3 flex items-center justify-between gap-2">
          <span className="flex items-center gap-3 text-xs text-neutral-500">
            {t.dueDate && (
              <span className={`inline-flex items-center gap-1 ${dueTone(t.dueDate, t.status)}`} title="กำหนดส่ง">
                <CalendarDays size={12} />
                {dueLabel(t.dueDate, t.status)}
              </span>
            )}
            <ChecklistProgress items={t.checklist} />
            {fileCount > 0 && (
              <span className="inline-flex items-center gap-0.5" title={`${fileCount} ไฟล์แนบ`}>
                <Paperclip size={12} />
                {fileCount}
              </span>
            )}
            {commentCount > 0 && (
              <span className="inline-flex items-center gap-0.5" title={`${commentCount} ความคิดเห็น`}>
                <MessageSquare size={12} />
                {commentCount}
              </span>
            )}
          </span>
          {t.assignees.length > 0 ? (
            <span className="flex items-center -space-x-1.5" title={`ผู้รับผิดชอบ: ${t.assignees.map((a) => a.name).join(", ")}`}>
              {t.assignees.slice(0, 3).map((a) => (
                <span key={a.id} className="rounded-full ring-2 ring-white dark:ring-neutral-900">
                  <Avatar name={a.name} src={avatarUrl(a.avatarKey)} size="sm" />
                </span>
              ))}
              {t.assignees.length > 3 && <span className="pl-2 text-[10px] font-medium text-neutral-500">+{t.assignees.length - 3}</span>}
            </span>
          ) : (
            t.createdBy && (
              <span title={`ผู้สร้าง: ${t.createdBy.name} (ยังไม่มีผู้รับผิดชอบ)`} className="opacity-60">
                <Avatar name={t.createdBy.name} src={avatarUrl(t.createdBy.avatarKey)} size="sm" />
              </span>
            )
          )}
        </div>
      )}
    </>
  );
}

/** "＋ เพิ่มการ์ด" under a column, and the popup it opens (also opened from the column header +). */
function AddCard({
  status,
  groupId,
  groups,
  people,
  open,
  onOpenChange,
}: {
  status: StatusKey;
  groupId?: string;
  groups: Option[];
  people: Person[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <>
      <button
        onClick={() => onOpenChange(true)}
        className="mt-2 flex items-center gap-1.5 rounded-lg px-2 py-2 text-left text-sm text-neutral-500 transition hover:bg-neutral-200/70 hover:text-neutral-800 dark:hover:bg-neutral-700/50 dark:hover:text-neutral-200"
      >
        <Plus size={15} /> เพิ่มการ์ด
      </button>
      {open && <CreateCardDialog status={status} groupId={groupId} groups={groups} people={people} onClose={() => onOpenChange(false)} />}
    </>
  );
}

function CreateCardDialog({ status: initialStatus, groupId, groups, people, onClose }: { status: StatusKey; groupId?: string; groups: Option[]; people: Person[]; onClose: () => void }) {
  const [assignees, setAssignees] = useState<string[]>([]);
  const [title, setTitle] = useState("");
  const [status, setStatusValue] = useState<StatusKey>(initialStatus);
  const [group, setGroup] = useState(groupId ?? "");
  const [due, setDue] = useState("");
  const [description, setDescription] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [comment, setComment] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const MAX = 20 * 1024 * 1024;

  function addFiles(list: FileList | File[]) {
    const picked = [...list];
    const big = picked.find((f) => f.size > MAX);
    if (big) return setError(`“${big.name}” ใหญ่เกิน 20 MB`);
    setError(null);
    setFiles((fs) => [...fs, ...picked].slice(0, 10));
  }

  function submit() {
    if (!title.trim()) return setError("กรุณาใส่ชื่อการ์ด");
    if (!groupId && !group) return setError("กรุณาเลือกกลุ่ม");
    setError(null);
    startTransition(async () => {
      setStep("กำลังสร้างการ์ด…");
      const res = await createTask({ title, status, groupId: group || null, assigneeId: null, description, dueDate: due || null, assigneeIds: assignees });
      if (!res?.id) {
        setStep(null);
        return setError("สร้างการ์ดไม่สำเร็จ");
      }
      if (files.length) {
        setStep(`กำลังอัปโหลด ${files.length} ไฟล์…`);
        const body = new FormData();
        files.forEach((f) => body.append("files", f));
        const up = await fetch(`/api/tasks/${res.id}/attachments`, { method: "POST", body });
        if (!up.ok) {
          const data = await up.json().catch(() => null);
          setError(`สร้างการ์ดแล้ว แต่แนบไฟล์ไม่สำเร็จ: ${data?.error ?? "ลองแนบใหม่ในการ์ด"}`);
        }
      }
      if (comment.trim()) {
        setStep("กำลังบันทึกความคิดเห็น…");
        await addComment(res.id, comment);
      }
      setStep(null);
      router.refresh();
      onClose();
    });
  }

  return (
    <Modal open onClose={onClose} locked={pending} title="เพิ่มการ์ด" icon={<Plus size={20} />} wide>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="ชื่อการ์ด"
          aria-label="ชื่อการ์ด"
          maxLength={200}
          className="w-full bg-transparent text-2xl font-bold outline-none placeholder:text-neutral-300"
        />

        <div className="mt-4 space-y-0.5">
          <PropRow icon={CircleDot} label="สถานะ">
            <Select
              value={status}
              onChange={(v) => setStatusValue(v as StatusKey)}
              searchable={false}
              className="w-44"
              aria-label="สถานะ"
              options={STATUSES.map((st) => ({ value: st.key, label: st.label, dot: st.dot }))}
            />
          </PropRow>
          {!groupId && (
            <PropRow icon={Users} label="กลุ่ม">
              <Select value={group} onChange={setGroup} placeholder="เลือกกลุ่ม" className="w-56" options={groupOptions(groups).filter((o) => o.value)} />
            </PropRow>
          )}
          <PropRow icon={UserCheck} label="ผู้รับผิดชอบ">
            <AssigneePicker people={people} value={assignees} onChange={setAssignees} />
          </PropRow>
          <PropRow icon={CalendarDays} label="กำหนดส่ง">
            <input
              type="date"
              value={due}
              onChange={(e) => setDue(e.target.value)}
              className="rounded-lg bg-transparent px-2 py-1 text-sm outline-none hover:bg-neutral-100 focus:bg-neutral-100 dark:hover:bg-neutral-800 dark:focus:bg-neutral-800"
            />
          </PropRow>
        </div>

        <hr className="my-4 border-neutral-100 dark:border-neutral-800" />

        <AutoTextarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter") submit();
          }}
          placeholder="รายละเอียด (ไม่บังคับ)"
          aria-label="รายละเอียด"
          className="min-h-20 text-[15px] leading-relaxed placeholder:text-neutral-400"
        />

        {/* Attach files now */}
        <div
          className="mt-4"
          onDragOver={(e) => {
            if (!e.dataTransfer.types.includes("Files")) return;
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            if (!e.dataTransfer.files.length) return;
            e.preventDefault();
            setDragOver(false);
            addFiles(e.dataTransfer.files);
          }}
        >
          <input ref={fileInput} type="file" multiple hidden onChange={(e) => e.target.files && addFiles(e.target.files)} />
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            className={`flex w-full items-center justify-center gap-2 rounded-xl border border-dashed px-3 py-2.5 text-sm transition ${
              dragOver ? "border-brand-blue bg-brand-blue/5 text-brand-blue" : "border-neutral-300 text-neutral-500 hover:bg-neutral-50 dark:border-neutral-700 dark:hover:bg-neutral-800/50"
            }`}
          >
            <UploadCloud size={16} /> แนบไฟล์หรือรูป (ลากมาวางได้)
          </button>
          {files.length > 0 && (
            <ul className="mt-2 space-y-1">
              {files.map((f, i) => (
                <li key={i} className="flex items-center gap-2 rounded-lg bg-neutral-50 px-3 py-1.5 text-sm dark:bg-neutral-800/50">
                  <Paperclip size={14} className="shrink-0 text-neutral-400" />
                  <span className="min-w-0 flex-1 truncate">{f.name}</span>
                  <span className="shrink-0 text-xs text-neutral-400">{formatBytes(f.size)}</span>
                  <button type="button" onClick={() => setFiles((fs) => fs.filter((_, j) => j !== i))} aria-label={`เอา ${f.name} ออก`} className="rounded p-0.5 text-neutral-400 hover:text-red-600">
                    <X size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* First comment */}
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-neutral-200 px-3 py-2 focus-within:border-brand-blue focus-within:ring-2 focus-within:ring-brand-blue/20 dark:border-neutral-700">
          <MessageSquare size={16} className="mt-0.5 shrink-0 text-neutral-400" />
          <AutoTextarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="เขียนความคิดเห็น (ไม่บังคับ)"
            aria-label="ความคิดเห็น"
            className="text-sm placeholder:text-neutral-400"
          />
        </div>

        {error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>}

        <div className="mt-5 flex items-center justify-end gap-2">
          {step && <span className="mr-auto text-xs text-neutral-500">{step}</span>}
          <button type="button" onClick={onClose} disabled={pending} className="btn-ghost">ยกเลิก</button>
          <button disabled={pending || !title.trim()} className="btn">
            {pending ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
            สร้างการ์ด{files.length ? ` · ${files.length} ไฟล์` : ""}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/** Auto-growing borderless textarea. */
function AutoTextarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [props.value]);
  return <textarea ref={ref} rows={1} {...props} className={`block w-full resize-none overflow-hidden bg-transparent outline-none ${props.className ?? ""}`} />;
}

function PropRow({ icon: Icon, label, children }: { icon: typeof Clock; label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-9 items-center gap-2 text-sm">
      <span className="flex w-32 shrink-0 items-center gap-2 text-neutral-500">
        <Icon size={15} />
        {label}
      </span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

/**
 * Notion-style side peek: big editable title, a property table, free-form description and files.
 * Everything saves automatically (debounced) — no save button.
 */
function TaskPeek({
  task,
  me,
  people,
  readOnly,
  onStatusChange,
  onClose,
}: {
  task: BoardTask;
  me: BoardMe;
  people: Person[];
  readOnly: boolean;
  onStatusChange: (s: StatusKey) => void;
  onClose: () => void;
}) {
  const router = useRouter();
  const [assignees, setAssignees] = useState<string[]>(task.assignees.map((a) => a.id));
  const assigneeTimer = useRef<number | undefined>(undefined);
  const pendingAssignees = useRef<string[] | null>(null);
  const flushAssignees = useRef(() => {
    const ids = pendingAssignees.current;
    if (!ids) return;
    pendingAssignees.current = null;
    void setTaskAssignees(task.id, ids).then(() => {
      setSaveState("saved");
      router.refresh();
    });
  }).current;
  /** Picking several people in a row is saved once (one notification), shortly after the last click. */
  function changeAssignees(ids: string[]) {
    setAssignees(ids);
    setSaveState("saving");
    pendingAssignees.current = ids;
    window.clearTimeout(assigneeTimer.current);
    assigneeTimer.current = window.setTimeout(flushAssignees, 800);
  }
  // Closing the panel right after picking still saves.
  useEffect(() => () => {
    window.clearTimeout(assigneeTimer.current);
    flushAssignees();
  }, [flushAssignees]);
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description ?? "");
  const [due, setDue] = useState(task.dueDate ? task.dueDate.slice(0, 10) : "");
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");
  const [menu, setMenu] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const first = useRef(true);
  const latest = useRef({ title, description, due });
  latest.current = { title, description, due };

  const save = useRef(async () => {
    const { title, description, due } = latest.current;
    if (!title.trim()) return;
    setSaveState("saving");
    await updateTask(task.id, { title, description, groupId: task.groupId, assigneeId: task.assigneeId, dueDate: due || null });
    setSaveState("saved");
  }).current;

  // Debounced autosave when a field really differs from the card. Comparing with the card (not
  // "skip the first run") also holds when dev Strict Mode runs effects twice.
  const dirty = title !== task.title || description !== (task.description ?? "") || due !== (task.dueDate?.slice(0, 10) ?? "");
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (readOnly || !dirty) return;
    setSaveState("saving");
    const t = window.setTimeout(() => void save(), 700);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, description, due, save]);

  function close() {
    if (!readOnly && dirty && title.trim()) void save();
    onClose();
  }

  useEffect(() => {
    // If a popup is open on top of the panel (confirm delete, etc.), Esc closes only that popup.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (document.querySelectorAll('[aria-modal="true"]').length > 1) return;
      close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const status = STATUSES.find((st) => st.key === task.status);

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={task.title}>
      <div className="absolute inset-0 bg-black/20 backdrop-blur-[1px]" onClick={close} />
      <aside className="peek-in absolute inset-y-0 right-0 flex w-full max-w-[640px] flex-col bg-white shadow-2xl dark:bg-neutral-900">
        {/* Top bar */}
        <div className="flex h-12 shrink-0 items-center gap-2 border-b border-neutral-100 px-4 text-xs text-neutral-500 dark:border-neutral-800">
          {task.group && (
            <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 font-medium ${groupColor(task.group.color).chip}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${groupColor(task.group.color).dot}`} />
              {task.group.name}
            </span>
          )}
          <span className="ml-auto">{saveState === "saving" ? "กำลังบันทึก…" : saveState === "saved" ? "บันทึกแล้ว" : ""}</span>
          {!readOnly && <div className="relative">
            <button type="button" onClick={() => setMenu((m) => !m)} aria-label="เมนู" className="rounded-lg p-1.5 hover:bg-neutral-100 dark:hover:bg-neutral-800">
              <MoreHorizontal size={18} />
            </button>
            {menu && (
              <div className="absolute right-0 top-full z-10 mt-1 w-48 rounded-xl border border-neutral-200 bg-white p-1 shadow-lg dark:border-neutral-700 dark:bg-neutral-900">
                <button
                  type="button"
                  onClick={() => {
                    setMenu(false);
                    setConfirmDelete(true);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10"
                >
                  <Trash2 size={15} /> ลบการ์ด
                </button>
              </div>
            )}
          </div>}
          <button type="button" onClick={close} aria-label="ปิด" className="rounded-lg p-1.5 hover:bg-neutral-100 dark:hover:bg-neutral-800">
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 pb-10 pt-8 sm:px-10">
          <AutoTextarea
            value={title}
            readOnly={readOnly}
            onChange={(e) => setTitle(e.target.value.replace(/\n/g, " "))}
            onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
            onBlur={() => !title.trim() && setTitle(task.title)}
            placeholder="ไม่มีชื่อ"
            aria-label="ชื่อการ์ด"
            className="text-2xl font-bold leading-tight placeholder:text-neutral-300 sm:text-3xl"
          />

          {/* Properties */}
          <div className="mt-5 space-y-0.5">
            <PropRow icon={CircleDot} label="สถานะ">
              <Select
                value={task.status}
                disabled={readOnly}
                onChange={(v) => onStatusChange(v as StatusKey)}
                searchable={false}
                className="w-44"
                aria-label="สถานะ"
                options={STATUSES.map((st) => ({ value: st.key, label: st.label, dot: st.dot }))}
              />
            </PropRow>
            {task.group && (
              <PropRow icon={Users} label="กลุ่ม">
                <span className="inline-flex items-center gap-1.5">
                  <span className={`h-2 w-2 rounded-full ${groupColor(task.group.color).dot}`} />
                  {task.group.name}
                </span>
              </PropRow>
            )}
            <PropRow icon={UserCheck} label="ผู้รับผิดชอบ">
              {readOnly ? (
                <span className="flex flex-wrap gap-1.5">
                  {task.assignees.length === 0 && <span className="text-neutral-400">—</span>}
                  {task.assignees.map((a) => (
                    <span key={a.id} className="inline-flex items-center gap-1.5 rounded-full bg-neutral-100 py-0.5 pl-0.5 pr-2 dark:bg-neutral-800">
                      <Avatar name={a.name} src={avatarUrl(a.avatarKey)} size="sm" />
                      {a.name}
                    </span>
                  ))}
                </span>
              ) : (
                <AssigneePicker people={people} value={assignees} onChange={changeAssignees} />
              )}
            </PropRow>
            <PropRow icon={User} label="ผู้สร้าง">
              {task.createdBy ? (
                <span className="inline-flex items-center gap-2">
                  <Avatar name={task.createdBy.name} src={avatarUrl(task.createdBy.avatarKey)} size="sm" />
                  {task.createdBy.name}
                </span>
              ) : (
                <span className="text-neutral-400">ไม่ทราบ</span>
              )}
            </PropRow>
            <PropRow icon={Clock} label="สร้างเมื่อ">
              <span className="text-neutral-700 dark:text-neutral-300">
                {new Date(task.createdAt).toLocaleString("th-TH", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
              </span>
            </PropRow>
            <PropRow icon={CalendarDays} label="กำหนดส่ง">
              <span className="inline-flex items-center gap-2">
                <input
                  type="date"
                  value={due}
                  disabled={readOnly}
                  onChange={(e) => setDue(e.target.value)}
                  className="rounded-lg bg-transparent px-2 py-1 text-sm outline-none hover:bg-neutral-100 focus:bg-neutral-100 disabled:hover:bg-transparent dark:hover:bg-neutral-800 dark:focus:bg-neutral-800"
                />
                {due && <span className={`text-xs ${dueTone(due, task.status)}`}>{dueLabel(due, task.status)}</span>}
                {due && !readOnly && (
                  <button type="button" onClick={() => setDue("")} className="text-xs text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200">
                    ล้าง
                  </button>
                )}
              </span>
            </PropRow>
            {status && <span className="sr-only">สถานะปัจจุบัน {status.label}</span>}
          </div>

          <hr className="my-6 border-neutral-100 dark:border-neutral-800" />

          <AutoTextarea
            value={description}
            readOnly={readOnly}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={readOnly ? "ไม่มีรายละเอียด" : "เขียนรายละเอียด หมายเหตุ หรือลิงก์…"}
            aria-label="รายละเอียด"
            className="min-h-24 text-[15px] leading-relaxed text-neutral-800 placeholder:text-neutral-400 dark:text-neutral-200"
          />

          <Checklist taskId={task.id} items={task.checklist} readOnly={readOnly} />
          <Attachments taskId={task.id} attachments={task.attachments} readOnly={readOnly} />
          <Comments taskId={task.id} comments={task.comments} me={me} people={people} readOnly={readOnly} />
        </div>
      </aside>
      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={async () => {
          await deleteTask(task.id);
          onClose();
        }}
        title="ลบการ์ดนี้?"
        description="ไฟล์แนบและความคิดเห็นในการ์ดจะถูกลบไปด้วย การลบนี้ย้อนกลับไม่ได้"
        confirmLabel="ลบการ์ด"
      >
        <p className="font-medium">{task.title}</p>
        <p className="mt-0.5 text-xs text-neutral-500">
          ไฟล์แนบ {task.attachments.length} · ความคิดเห็น {task.comments.length}
        </p>
      </ConfirmDialog>
    </div>
  );
}

function groupOptions(groups: Option[]): SelectOption[] {
  return [{ value: "", label: "ไม่ระบุกลุ่ม" }, ...groups.map((g) => ({ value: g.id, label: g.name, dot: groupColor(g.color).dot }))];
}

