"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, BellOff, CheckCheck, AlarmClock, Trash2 } from "lucide-react";
import { clearNotifications, markNotificationsRead } from "@/app/actions";
import type { NotificationItem } from "@/lib/notifications";
import { relativeTime } from "@/lib/ui";
import { Avatar } from "./Avatar";

const POLL_MS = 30_000;

export function NotificationBell({ initial }: { initial: { items: NotificationItem[]; unread: number } }) {
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Fresh server data (e.g. after the user's own action triggers a refresh).
  useEffect(() => setData(initial), [initial]);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (res.ok) setData(await res.json());
    } catch {
      // offline or server restarting; try again next tick
    }
  }, []);

  // Poll while the tab is visible so other people's actions show up without reloading.
  useEffect(() => {
    // The bell is rendered twice (mobile bar + desktop bar); only the visible copy polls.
    const tick = () => document.visibilityState === "visible" && ref.current?.offsetParent && refresh();
    const id = window.setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [refresh]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next) refresh();
    // Closing the panel marks everything as read (items stay highlighted while it's open).
    if (!next && data.unread > 0) markRead();
  }

  async function markRead() {
    setData((d) => ({ unread: 0, items: d.items.map((i) => ({ ...i, unread: false })) }));
    await markNotificationsRead();
  }

  async function clearAll() {
    setData({ unread: 0, items: [] });
    await clearNotifications();
  }

  function go(item: NotificationItem) {
    setOpen(false);
    if (data.unread > 0) markRead();
    if (item.href) router.push(item.href);
  }

  const badge = data.unread > 9 ? "9+" : String(data.unread);

  return (
    <div ref={ref} className="relative">
      <button
        onClick={toggle}
        aria-label={data.unread ? `การแจ้งเตือน ${data.unread} รายการที่ยังไม่อ่าน` : "การแจ้งเตือน"}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={`relative flex h-10 w-10 items-center justify-center rounded-full transition ${
          open ? "bg-neutral-200/70 dark:bg-neutral-800" : "hover:bg-neutral-100 dark:hover:bg-neutral-800"
        }`}
      >
        <Bell size={20} className={data.unread ? "text-neutral-900 dark:text-white" : "text-neutral-500"} />
        {data.unread > 0 && (
          <span className="absolute right-1 top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold leading-none text-white ring-2 ring-white dark:ring-neutral-900">
            {badge}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="การแจ้งเตือน"
          className="absolute right-0 top-full z-40 mt-2 w-[min(24rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-xl animate-in dark:border-neutral-700 dark:bg-neutral-900"
        >
          <div className="flex items-center justify-between border-b border-neutral-100 px-4 py-3 dark:border-neutral-800">
            <h2 className="font-semibold">การแจ้งเตือน</h2>
            <div className="flex items-center gap-1">
              {data.unread > 0 && (
                <button onClick={markRead} className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs text-brand-blue hover:bg-brand-blue/10">
                  <CheckCheck size={14} />
                  อ่านทั้งหมดแล้ว
                </button>
              )}
              {data.items.length > 0 && (
                <button onClick={clearAll} className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs text-neutral-500 hover:bg-neutral-100 hover:text-neutral-800 dark:hover:bg-neutral-800 dark:hover:text-neutral-200">
                  <Trash2 size={14} />
                  ล้างทั้งหมด
                </button>
              )}
            </div>
          </div>

          {data.items.length === 0 ? (
            <div className="flex flex-col items-center px-6 py-12 text-center text-sm text-neutral-400">
              <BellOff size={28} className="mb-2" />
              ยังไม่มีการแจ้งเตือน
            </div>
          ) : (
            <ul className="max-h-[min(28rem,70dvh)] overflow-y-auto py-1">
              {data.items.map((n) => (
                <li key={n.id}>
                  <button
                    onClick={() => go(n)}
                    disabled={!n.href}
                    className={`flex w-full items-start gap-3 px-4 py-3 text-left transition enabled:hover:bg-neutral-50 dark:enabled:hover:bg-neutral-800/60 ${
                      n.unread ? "bg-brand-blue/[0.04]" : ""
                    }`}
                  >
                    {n.kind === "due" ? (
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                        <AlarmClock size={16} />
                      </span>
                    ) : (
                      <Avatar name={n.actorName} src={n.actorAvatar} />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm leading-snug text-neutral-700 dark:text-neutral-300">
                        {n.kind === "due" ? (
                          n.text
                        ) : (
                          <>
                            <span className="font-semibold text-neutral-900 dark:text-white">{n.actorName}</span> {n.text}
                          </>
                        )}
                      </p>
                      <p className={`mt-0.5 text-xs ${n.unread ? "font-medium text-brand-blue" : "text-neutral-500"}`}>{relativeTime(n.createdAt)}</p>
                    </div>
                    {n.unread && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-blue" aria-label="ยังไม่อ่าน" />}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
