"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { createTask, deleteTask, moveTask, updateTask } from "@/app/actions";
import { STATUSES, groupColor, type StatusKey } from "@/lib/ui";
import { Paperclip } from "lucide-react";
import { Attachments, attachmentUrl, isPreviewableImage, type AttachmentInfo } from "./Attachments";
import { Avatar } from "./Avatar";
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
  createdBy: { id: string; name: string } | null;
  createdAt: string;
  updatedAt: string;
  attachments: AttachmentInfo[];
};
type Option = { id: string; name: string; groupId?: string | null; color?: string };

type Props = {
  tasks: BoardTask[];
  members: Option[];
  groups: Option[];
  /** When set, the board is locked to this group. */
  groupId?: string;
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

export function KanbanBoard({ tasks: initial, members, groups, groupId }: Props) {
  const [tasks, setTasks] = useState(initial);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const editing = editingId ? (tasks.find((t) => t.id === editingId) ?? null) : null;
  const [, startTransition] = useTransition();
  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;
  const suppressClick = useRef(false);

  useEffect(() => setTasks(initial), [initial]);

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

  /** Pointer-based drag: mouse drags after 5px, touch drags after a 250ms long-press (so normal scrolling still works). */
  function onPointerDown(e: React.PointerEvent<HTMLElement>, task: BoardTask) {
    if (e.button !== 0) return;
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
              <header className="flex items-center gap-2 px-2 py-2">
                <span className={`h-2 w-2 rounded-full ${s.dot}`} />
                <h2 className="text-sm font-medium">{s.label}</h2>
                <span className="text-xs text-neutral-500">{items.length}</span>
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

              <AddCard status={s.key} groupId={groupId} groups={groups} members={members} />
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
        <TaskDialog key={editing.id} task={editing} members={members} groups={groups} lockGroup={!!groupId} onClose={() => setEditingId(null)} />
      )}
    </>
  );
}

function CardBody({ task: t, showGroup }: { task: BoardTask; showGroup: boolean }) {
  const cover = t.attachments.find(isPreviewableImage);
  const fileCount = t.attachments.length;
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
      {(t.assignee || t.dueDate || fileCount > 0) && (
        <div className="mt-3 flex items-center justify-between gap-2">
          <span className="flex items-center gap-3 text-xs text-neutral-500">
            {t.dueDate && <span>📅 {new Date(t.dueDate).toLocaleDateString("th-TH", { day: "numeric", month: "short" })}</span>}
            {fileCount > 0 && (
              <span className="inline-flex items-center gap-0.5" title={`${fileCount} ไฟล์แนบ`}>
                <Paperclip size={12} />
                {fileCount}
              </span>
            )}
          </span>
          {t.assignee && <Avatar name={t.assignee.name} size="sm" />}
        </div>
      )}
    </>
  );
}

function AddCard({ status, groupId, groups, members }: { status: StatusKey; groupId?: string; groups: Option[]; members: Option[] }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [group, setGroup] = useState(groupId ?? "");
  const [assignee, setAssignee] = useState("");
  const [pending, startTransition] = useTransition();

  const eligible = members.filter((m) => !group || m.groupId === group);

  if (!open)
    return (
      <button onClick={() => setOpen(true)} className="mt-2 rounded-lg px-2 py-2 text-left text-sm text-neutral-500 hover:bg-neutral-200/70 dark:hover:bg-neutral-700/50">
        ＋ เพิ่มการ์ด
      </button>
    );

  return (
    <form
      className="mt-2 space-y-2 rounded-xl bg-white p-2 dark:bg-neutral-900"
      onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim()) return;
        startTransition(async () => {
          await createTask({ title, status, groupId: group || null, assigneeId: assignee || null });
          setTitle("");
          setAssignee("");
          setOpen(false);
        });
      }}
    >
      <textarea autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="ชื่องาน…" rows={2} className="input resize-none" />
      {!groupId && (
        <Select
          value={group}
          onChange={(v) => { setGroup(v); setAssignee(""); }}
          placeholder="เลือกกลุ่ม"
          options={groupOptions(groups)}
        />
      )}
      <Select value={assignee} onChange={setAssignee} placeholder="ผู้รับผิดชอบ" options={memberOptions(eligible)} />
      <div className="flex gap-2">
        <button disabled={pending} className="btn py-1.5">เพิ่ม</button>
        <button type="button" onClick={() => setOpen(false)} className="rounded-full px-3 text-sm text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800">
          ยกเลิก
        </button>
      </div>
    </form>
  );
}

function TaskDialog({ task, members, groups, lockGroup, onClose }: { task: BoardTask; members: Option[]; groups: Option[]; lockGroup: boolean; onClose: () => void }) {
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description ?? "");
  const [group, setGroup] = useState(task.groupId ?? "");
  const [assignee, setAssignee] = useState(task.assigneeId ?? "");
  const [due, setDue] = useState(task.dueDate ? task.dueDate.slice(0, 10) : "");
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const eligible = members.filter((m) => !group || m.groupId === group || m.id === assignee);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" onClick={onClose}>
      <div className="card max-h-[92dvh] w-full max-w-2xl overflow-y-auto p-5 shadow-xl sm:p-6" onClick={(e) => e.stopPropagation()}>
        <input value={title} onChange={(e) => setTitle(e.target.value)} className="w-full bg-transparent text-lg font-semibold outline-none" />
        <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-neutral-500">
          {task.createdBy && (
            <>
              <Avatar name={task.createdBy.name} size="sm" />
              เพิ่มโดย <span className="font-medium text-neutral-700 dark:text-neutral-300">{task.createdBy.name}</span> ·
            </>
          )}
          {new Date(task.createdAt).toLocaleString("th-TH", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
        </p>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="รายละเอียด…"
          rows={4}
          className="input mt-3 resize-none"
        />
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="text-xs text-neutral-500">
            กลุ่ม
            <Select disabled={lockGroup} value={group} onChange={setGroup} className="mt-1" options={groupOptions(groups)} />
          </label>
          <label className="text-xs text-neutral-500">
            ผู้รับผิดชอบ
            <Select value={assignee} onChange={setAssignee} className="mt-1" options={memberOptions(eligible)} />
          </label>
          <label className="text-xs text-neutral-500">
            กำหนดส่ง
            <input type="date" value={due} onChange={(e) => setDue(e.target.value)} className="input mt-1" />
          </label>
        </div>
        <Attachments taskId={task.id} attachments={task.attachments} />
        <div className="mt-5 flex items-center justify-between">
          <button
            disabled={pending}
            onClick={() => startTransition(async () => { await deleteTask(task.id); onClose(); })}
            className="rounded-full px-3 py-2 text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10"
          >
            ลบการ์ด
          </button>
          <div className="flex gap-2">
            <button onClick={onClose} className="btn-ghost">ยกเลิก</button>
            <button
              disabled={pending || !title.trim()}
              onClick={() =>
                startTransition(async () => {
                  await updateTask(task.id, { title, description, groupId: group || null, assigneeId: assignee || null, dueDate: due || null });
                  onClose();
                })
              }
              className="btn"
            >
              บันทึก
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function groupOptions(groups: Option[]): SelectOption[] {
  return [{ value: "", label: "ไม่ระบุกลุ่ม" }, ...groups.map((g) => ({ value: g.id, label: g.name, dot: groupColor(g.color).dot }))];
}

function memberOptions(members: Option[]): SelectOption[] {
  return [{ value: "", label: "ไม่ระบุผู้รับผิดชอบ" }, ...members.map((m) => ({ value: m.id, label: m.name, avatar: m.name }))];
}
