"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ListChecks, Plus, X } from "lucide-react";
import { addChecklistItem, deleteChecklistItem, setChecklistItem } from "@/app/actions";

export type ChecklistItemInfo = { id: string; text: string; done: boolean };

/** Small progress pill used on cards and in "งานของฉัน". */
export function ChecklistProgress({ items }: { items: Pick<ChecklistItemInfo, "done">[] }) {
  if (items.length === 0) return null;
  const done = items.filter((i) => i.done).length;
  const all = done === items.length;
  return (
    <span
      className={`inline-flex items-center gap-0.5 ${all ? "rounded-full bg-emerald-50 px-1.5 font-medium text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" : ""}`}
      title={`Checklist ${done}/${items.length}`}
    >
      <ListChecks size={12} />
      {done}/{items.length}
    </span>
  );
}

/** Tick-box steps inside a card: optimistic toggles, Enter to add the next one. */
export function Checklist({ taskId, items: initial, readOnly = false }: { taskId: string; items: ChecklistItemInfo[]; readOnly?: boolean }) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [draft, setDraft] = useState("");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Keep in sync with the server after refreshes (ignoring temporary rows still being saved).
  useEffect(() => setItems((cur) => [...initial, ...cur.filter((i) => i.id.startsWith("tmp-") && !initial.some((s) => s.text === i.text))]), [initial]);

  const done = items.filter((i) => i.done).length;
  const pct = items.length ? Math.round((done / items.length) * 100) : 0;

  async function add() {
    const text = draft.trim();
    if (!text) return;
    const tmp = { id: `tmp-${Date.now()}`, text, done: false };
    setItems((xs) => [...xs, tmp]);
    setDraft("");
    setError(null);
    const res = await addChecklistItem(taskId, text);
    if (!res.ok) {
      setItems((xs) => xs.filter((x) => x.id !== tmp.id));
      setDraft(text);
      return setError(res.error);
    }
    setItems((xs) => xs.map((x) => (x.id === tmp.id ? { ...x, id: res.id } : x)));
    router.refresh();
  }

  async function toggle(id: string, value: boolean) {
    setItems((xs) => xs.map((x) => (x.id === id ? { ...x, done: value } : x)));
    const res = await setChecklistItem(id, { done: value });
    if (!res.ok) setError(res.error);
    router.refresh();
  }

  async function rename(id: string, text: string) {
    setEditing(null);
    const old = items.find((x) => x.id === id);
    if (!old || old.text === text.trim()) return;
    if (!text.trim()) return;
    setItems((xs) => xs.map((x) => (x.id === id ? { ...x, text: text.trim() } : x)));
    const res = await setChecklistItem(id, { text });
    if (!res.ok) setError(res.error);
    router.refresh();
  }

  async function remove(id: string) {
    setItems((xs) => xs.filter((x) => x.id !== id));
    await deleteChecklistItem(id);
    router.refresh();
  }

  if (readOnly && items.length === 0) return null;

  return (
    <section className="mt-5">
      <div className="mb-2 flex items-center gap-2">
        <h3 className="flex items-center gap-1.5 text-sm font-medium">
          <ListChecks size={15} />
          Checklist
        </h3>
        {items.length > 0 && (
          <>
            <span className="text-xs tabular-nums text-neutral-400">
              {done}/{items.length}
            </span>
            <div className="h-1.5 flex-1 rounded-full bg-neutral-100 dark:bg-neutral-800">
              <div className={`h-1.5 rounded-full transition-all ${pct === 100 ? "bg-emerald-500" : "bg-brand-blue"}`} style={{ width: `${pct}%` }} />
            </div>
          </>
        )}
      </div>

      <ul className="space-y-0.5">
        {items.map((it) => (
          <li key={it.id} className="group flex items-center gap-2.5 rounded-lg px-1.5 py-1 hover:bg-neutral-50 dark:hover:bg-neutral-800/50">
            <button
              type="button"
              role="checkbox"
              aria-checked={it.done}
              aria-label={it.text}
              disabled={readOnly || it.id.startsWith("tmp-")}
              onClick={() => toggle(it.id, !it.done)}
              className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border transition ${
                it.done ? "border-brand-blue bg-brand-blue text-white" : "border-neutral-300 bg-white hover:border-brand-blue dark:border-neutral-600 dark:bg-neutral-900"
              }`}
            >
              {it.done && <Check size={13} strokeWidth={3} />}
            </button>
            {editing === it.id ? (
              <input
                autoFocus
                defaultValue={it.text}
                maxLength={300}
                onBlur={(e) => rename(it.id, e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing) e.currentTarget.blur();
                  if (e.key === "Escape") {
                    e.stopPropagation();
                    setEditing(null);
                  }
                }}
                className="min-w-0 flex-1 rounded bg-transparent text-sm outline-none ring-1 ring-brand-blue/40"
              />
            ) : (
              <span
                onClick={() => !readOnly && !it.id.startsWith("tmp-") && setEditing(it.id)}
                className={`min-w-0 flex-1 break-words text-sm ${it.done ? "text-neutral-400 line-through" : "text-neutral-800 dark:text-neutral-200"} ${readOnly ? "" : "cursor-text"}`}
              >
                {it.text}
              </span>
            )}
            {!readOnly && !it.id.startsWith("tmp-") && (
              <button
                type="button"
                onClick={() => remove(it.id)}
                aria-label={`ลบ ${it.text}`}
                className="rounded p-0.5 text-neutral-400 opacity-0 transition hover:text-red-600 focus:opacity-100 group-hover:opacity-100"
              >
                <X size={14} />
              </button>
            )}
          </li>
        ))}
      </ul>

      {!readOnly &&
        (adding || items.length > 0 ? (
          <div className="mt-1 flex items-center gap-2.5 px-1.5">
            <Plus size={18} className="shrink-0 text-neutral-300" />
            <input
              ref={inputRef}
              value={draft}
              autoFocus={adding}
              maxLength={300}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void add();
                }
                if (e.key === "Escape" && draft) {
                  e.stopPropagation();
                  setDraft("");
                }
              }}
              onBlur={() => !draft && items.length === 0 && setAdding(false)}
              placeholder="เพิ่มรายการ… (Enter เพื่อเพิ่มต่อ)"
              className="min-w-0 flex-1 bg-transparent py-1 text-sm outline-none placeholder:text-neutral-400"
            />
          </div>
        ) : (
          <button type="button" onClick={() => setAdding(true)} className="btn-ghost h-8 px-3 text-xs">
            <Plus size={14} /> เพิ่ม checklist
          </button>
        ))}
      {error && <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>}
    </section>
  );
}
