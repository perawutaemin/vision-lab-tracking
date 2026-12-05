"use client";

import { useState } from "react";
import { ChevronDown, ChevronsDownUp, ChevronsUpDown } from "lucide-react";
import { Avatar } from "./Avatar";
import { DeleteDailyButton } from "./DailyEditor";

export type DailyEntry = {
  id: string;
  userId: string;
  name: string;
  avatar: string | null;
  content: string;
  time: string; // already formatted (HH:mm, Thai time)
  edited: boolean;
};

/** Compact Daily list: one line per person, click to read the whole entry. */
export function DailyEntryList({ entries, meId, canModerate }: { entries: DailyEntry[]; meId: string; canModerate: boolean }) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  const allOpen = entries.length > 0 && open.size === entries.length;

  const toggle = (id: string) =>
    setOpen((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  if (entries.length === 0) return <p className="py-6 text-center text-sm text-neutral-400">ยังไม่มีใครเขียนวันนี้</p>;

  // My entry first, then by time written.
  const sorted = [...entries].sort((a, b) => Number(b.userId === meId) - Number(a.userId === meId));

  return (
    <div>
      {entries.length > 1 && (
        <div className="mb-1 flex justify-end">
          <button
            type="button"
            onClick={() => setOpen(allOpen ? new Set() : new Set(entries.map((e) => e.id)))}
            className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs text-neutral-500 hover:bg-neutral-100 hover:text-neutral-800 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
          >
            {allOpen ? <ChevronsDownUp size={13} /> : <ChevronsUpDown size={13} />}
            {allOpen ? "ย่อทั้งหมด" : "ขยายทั้งหมด"}
          </button>
        </div>
      )}
      <ul className="divide-y divide-neutral-100 dark:divide-neutral-800">
        {sorted.map((e) => {
          const isOpen = open.has(e.id);
          const isMine = e.userId === meId;
          return (
            <li key={e.id} className="group">
              <div className="flex items-start gap-2.5 py-2.5">
                <Avatar name={e.name} src={e.avatar} size="sm" />
                <button
                  type="button"
                  onClick={() => toggle(e.id)}
                  aria-expanded={isOpen}
                  className="min-w-0 flex-1 text-left"
                >
                  <span className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-medium">{e.name}</span>
                    {isMine && <span className="shrink-0 text-[11px] text-neutral-400">(คุณ)</span>}
                    <span className="ml-auto shrink-0 text-[11px] tabular-nums text-neutral-400">
                      {e.time}
                      {e.edited && " · แก้ไข"}
                    </span>
                    <ChevronDown size={14} className={`shrink-0 text-neutral-400 transition ${isOpen ? "rotate-180" : ""}`} />
                  </span>
                  <span
                    className={`mt-0.5 block text-sm leading-relaxed text-neutral-600 dark:text-neutral-400 ${
                      isOpen ? "whitespace-pre-wrap break-words" : "truncate"
                    }`}
                  >
                    {isOpen ? e.content : e.content.replace(/\s*\n\s*/g, "  ")}
                  </span>
                </button>
                {canModerate && !isMine && (
                  <span className="opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
                    <DeleteDailyButton id={e.id} name={e.name} />
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
