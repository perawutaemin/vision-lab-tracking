"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Search, UserPlus, X } from "lucide-react";
import { Avatar } from "./Avatar";

export type Person = { id: string; name: string; avatarKey?: string | null };
const avatarSrc = (key?: string | null) => (key ? `/api/avatars/${key}` : null);

/** Notion-style people property: shows who's assigned; click to pick several from the group. */
export function AssigneePicker({ people, value, onChange }: { people: Person[]; value: string[]; onChange: (ids: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const selected = people.filter((p) => value.includes(p.id));

  useEffect(() => {
    if (!open) return;
    setQuery("");
    requestAnimationFrame(() => searchRef.current?.focus());
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation(); // don't close the surrounding panel/dialog
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? people.filter((p) => p.name.toLowerCase().includes(q)) : people;
  }, [people, query]);

  // Track the latest selection in a ref so quick successive clicks don't overwrite each other.
  const latest = useRef(value);
  latest.current = value;
  const toggle = (id: string) => {
    const cur = latest.current;
    const next = cur.includes(id) ? cur.filter((v) => v !== id) : [...cur, id];
    latest.current = next;
    onChange(next);
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="flex min-h-8 max-w-full flex-wrap items-center gap-1.5 rounded-lg px-1.5 py-1 text-left text-sm transition hover:bg-neutral-100 dark:hover:bg-neutral-800"
      >
        {selected.length === 0 ? (
          <span className="inline-flex items-center gap-1.5 text-neutral-400">
            <UserPlus size={15} /> เพิ่มผู้รับผิดชอบ
          </span>
        ) : (
          selected.map((p) => (
            <span key={p.id} className="inline-flex items-center gap-1.5 rounded-full bg-neutral-100 py-0.5 pl-0.5 pr-2 dark:bg-neutral-800">
              <Avatar name={p.name} src={avatarSrc(p.avatarKey)} size="sm" />
              <span className="max-w-[9rem] truncate">{p.name}</span>
            </span>
          ))
        )}
      </button>

      {open && (
        <div className="absolute left-0 top-full z-30 mt-1 w-72 overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-xl animate-in dark:border-neutral-700 dark:bg-neutral-900">
          <div className="flex items-center gap-2 border-b border-neutral-100 px-3 dark:border-neutral-800">
            <Search size={15} className="shrink-0 text-neutral-400" />
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ค้นหาคนในกลุ่ม…"
              className="h-10 w-full bg-transparent text-sm outline-none placeholder:text-neutral-400"
            />
            {value.length > 0 && (
              <button type="button" onClick={() => onChange([])} title="ล้างทั้งหมด" className="shrink-0 rounded p-1 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200">
                <X size={14} />
              </button>
            )}
          </div>
          <ul role="listbox" aria-multiselectable="true" className="max-h-64 overflow-y-auto p-1.5">
            {filtered.map((p) => {
              const on = value.includes(p.id);
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={on}
                    onClick={() => toggle(p.id)}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-sm transition ${on ? "bg-brand-blue/5" : "hover:bg-neutral-100 dark:hover:bg-neutral-800"}`}
                  >
                    <Avatar name={p.name} src={avatarSrc(p.avatarKey)} size="sm" />
                    <span className="min-w-0 flex-1 truncate">{p.name}</span>
                    <Check size={16} className={`shrink-0 text-brand-blue ${on ? "opacity-100" : "opacity-0"}`} />
                  </button>
                </li>
              );
            })}
            {filtered.length === 0 && <li className="px-3 py-6 text-center text-sm text-neutral-400">ไม่พบรายชื่อ</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
