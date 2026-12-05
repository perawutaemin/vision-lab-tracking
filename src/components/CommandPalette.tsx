"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { CornerDownLeft, LayoutDashboard, ListTodo, Loader2, Megaphone, Search, SquareKanban, UserRound, UsersRound, type LucideIcon } from "lucide-react";
import type { SearchHit } from "@/app/api/search/route";
import { groupColor } from "@/lib/ui";
import { Avatar } from "./Avatar";

const SECTION: Record<SearchHit["type"], { label: string; icon: LucideIcon }> = {
  task: { label: "การ์ด", icon: SquareKanban },
  group: { label: "โปรเจ็ค", icon: UsersRound },
  announcement: { label: "ประกาศ", icon: Megaphone },
  user: { label: "ผู้ใช้", icon: UserRound },
};

const QUICK: { title: string; href: string; icon: LucideIcon }[] = [
  { title: "Dashboard", href: "/", icon: LayoutDashboard },
  { title: "งานของฉัน", href: "/my-tasks", icon: ListTodo },
  { title: "ประกาศ", href: "/announcements", icon: Megaphone },
  { title: "กลุ่มวิจัย", href: "/groups", icon: UsersRound },
];

export const isMac = () => typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

/** Opens with ⌘K / Ctrl+K anywhere, or from the sidebar button (window event "open-search"). */
export function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [index, setIndex] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("open-search", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("open-search", onOpen);
    };
  }, []);

  useEffect(() => {
    if (!open) {
      setQ("");
      setHits([]);
      setIndex(0);
    }
  }, [open]);

  // Debounced fetch; stale responses are dropped.
  useEffect(() => {
    const term = q.trim();
    if (!term) {
      setHits([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const ctrl = new AbortController();
    const t = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(term)}`, { signal: ctrl.signal, cache: "no-store" });
        const data = (await res.json()) as { hits: SearchHit[] };
        setHits(data.hits ?? []);
        setIndex(0);
      } catch {
        /* aborted */
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, 180);
    return () => {
      ctrl.abort();
      window.clearTimeout(t);
    };
  }, [q]);

  const items: { title: string; subtitle?: string; href: string; hit?: SearchHit; icon?: LucideIcon }[] = q.trim()
    ? hits.map((h) => ({ title: h.title, subtitle: h.subtitle, href: h.href, hit: h }))
    : QUICK.map((x) => ({ ...x, subtitle: "ไปที่หน้า" }));

  const go = useCallback(
    (href: string) => {
      setOpen(false);
      router.push(href);
    },
    [router],
  );

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-idx="${index}"]`)?.scrollIntoView({ block: "nearest" });
  }, [index]);

  if (!open) return null;

  let lastType: string | null = null;

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-start justify-center px-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="ค้นหา">
      <div className="absolute inset-0 bg-black/30 backdrop-blur-[2px]" onClick={() => setOpen(false)} />
      <div className="relative w-full max-w-xl overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-2xl dark:border-neutral-700 dark:bg-neutral-900">
        <div className="flex items-center gap-3 border-b border-neutral-100 px-4 dark:border-neutral-800">
          {loading ? <Loader2 size={18} className="shrink-0 animate-spin text-neutral-400" /> : <Search size={18} className="shrink-0 text-neutral-400" />}
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setIndex((i) => Math.min(i + 1, items.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setIndex((i) => Math.max(i - 1, 0));
              } else if (e.key === "Enter" && items[index]) {
                e.preventDefault();
                go(items[index].href);
              } else if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                setOpen(false);
              }
            }}
            placeholder="ค้นหาการ์ด โปรเจ็ค ประกาศ…"
            aria-label="ค้นหา"
            className="h-14 min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-neutral-400"
          />
          <kbd className="hidden rounded-md border border-neutral-200 px-1.5 py-0.5 text-[11px] text-neutral-400 sm:block dark:border-neutral-700">esc</kbd>
        </div>

        <div ref={listRef} className="max-h-[min(60vh,28rem)] overflow-y-auto p-2" role="listbox">
          {q.trim() && !loading && hits.length === 0 && <p className="px-3 py-10 text-center text-sm text-neutral-500">ไม่พบ “{q.trim()}”</p>}
          {items.map((it, i) => {
            const type = it.hit?.type ?? "quick";
            const header = type !== lastType ? (type === "quick" ? "ไปที่" : SECTION[it.hit!.type].label) : null;
            lastType = type;
            const Icon = it.icon ?? (it.hit ? SECTION[it.hit.type].icon : Search);
            return (
              <div key={`${type}-${it.hit?.id ?? it.href}`}>
                {header && <p className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wide text-neutral-400 first:pt-1">{header}</p>}
                <button
                  type="button"
                  data-idx={i}
                  role="option"
                  aria-selected={i === index}
                  onMouseMove={() => setIndex(i)}
                  onClick={() => go(it.href)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left ${i === index ? "bg-neutral-100 dark:bg-neutral-800" : ""}`}
                >
                  {it.hit?.type === "user" ? (
                    <Avatar name={it.title} src={it.hit.avatar ?? null} size="sm" />
                  ) : (
                    <span className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-neutral-100 text-neutral-500 dark:bg-neutral-800">
                      <Icon size={15} />
                      {it.hit?.color && <span className={`absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full ring-2 ring-white dark:ring-neutral-900 ${groupColor(it.hit.color).dot}`} />}
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">{it.title}</span>
                    {it.subtitle && <span className="block truncate text-xs text-neutral-500">{it.subtitle}</span>}
                  </span>
                  {i === index && <CornerDownLeft size={14} className="shrink-0 text-neutral-400" />}
                </button>
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-4 border-t border-neutral-100 px-4 py-2 text-[11px] text-neutral-400 dark:border-neutral-800">
          <span>↑↓ เลือก</span>
          <span>Enter เปิด</span>
          <span className="ml-auto">{isMac() ? "⌘" : "Ctrl"} K เปิด/ปิด</span>
        </div>
      </div>
    </div>,
    document.body,
  );
}
