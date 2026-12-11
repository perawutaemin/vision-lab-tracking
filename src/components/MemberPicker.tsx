"use client";

import { useMemo, useState } from "react";
import { Check, Search, X } from "lucide-react";
import { avatarUrl } from "@/lib/ui";
import { Avatar } from "./Avatar";

export type Candidate = { id: string; name: string; avatarKey: string | null; groupNames: string[]; studentId?: string | null; isMain?: boolean };

/** Searchable checklist for picking several people; selected ones show as removable chips. */
export function MemberPicker({
  candidates,
  selected,
  onChange,
}: {
  candidates: Candidate[];
  selected: string[];
  onChange: (ids: string[]) => void;
}) {
  const [query, setQuery] = useState("");
  const chosen = new Set(selected);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? candidates.filter((c) => c.name.toLowerCase().includes(q) || c.studentId?.includes(q) || c.groupNames.some((g) => g.toLowerCase().includes(q)))
      : candidates;
    // People without a group first: they're the usual picks for a new group.
    return [...list].sort((a, b) => a.groupNames.length - b.groupNames.length || a.name.localeCompare(b.name, "th"));
  }, [candidates, query]);

  const toggle = (id: string) => onChange(chosen.has(id) ? selected.filter((s) => s !== id) : [...selected, id]);
  const picked = candidates.filter((c) => chosen.has(c.id));

  return (
    <div>
      {picked.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {picked.map((c) => (
            <span key={c.id} className="inline-flex items-center gap-1.5 rounded-full bg-brand-blue/10 py-0.5 pl-0.5 pr-1 text-xs font-medium text-brand-blue dark:text-blue-300">
              <Avatar name={c.name} src={avatarUrl(c.avatarKey)} size="sm" />
              {c.name}
              <button type="button" onClick={() => toggle(c.id)} aria-label={`เอา ${c.name} ออก`} className="rounded-full p-0.5 hover:bg-brand-blue/15">
                <X size={12} />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-neutral-300 dark:border-neutral-700">
        <div className="flex items-center gap-2 border-b border-neutral-200 px-3 dark:border-neutral-700">
          <Search size={15} className="shrink-0 text-neutral-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
            placeholder="ค้นหาชื่อ รหัสนิสิต หรือกลุ่ม…"
            className="h-9 w-full bg-transparent text-sm outline-none placeholder:text-neutral-400"
          />
        </div>
        <ul role="listbox" aria-multiselectable="true" className="max-h-52 overflow-y-auto p-1">
          {filtered.map((c) => {
            const on = chosen.has(c.id);
            return (
              <li key={c.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={on}
                  onClick={() => toggle(c.id)}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm transition ${on ? "bg-brand-blue/5" : "hover:bg-neutral-100 dark:hover:bg-neutral-800"}`}
                >
                  <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${on ? "border-brand-blue bg-brand-blue text-white" : "border-neutral-300 dark:border-neutral-600"}`}>
                    {on && <Check size={12} strokeWidth={3} />}
                  </span>
                  <Avatar name={c.name} src={avatarUrl(c.avatarKey)} size="sm" />
                  <span className="min-w-0 flex-1 truncate">
                    {c.name}
                    {c.isMain && <span className="ml-1.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">ผู้ดูแลหลัก</span>}
                  </span>
                  <span
                    title={c.groupNames.join(", ")}
                    className={`max-w-[45%] shrink-0 truncate text-xs ${c.groupNames.length ? "text-neutral-400" : "text-emerald-600 dark:text-emerald-400"}`}
                  >
                    {c.groupNames.length ? c.groupNames.join(", ") : "ยังไม่มีกลุ่ม"}
                  </span>
                </button>
              </li>
            );
          })}
          {filtered.length === 0 && <li className="px-3 py-6 text-center text-sm text-neutral-400">ไม่พบรายชื่อ</li>}
        </ul>
      </div>
    </div>
  );
}
