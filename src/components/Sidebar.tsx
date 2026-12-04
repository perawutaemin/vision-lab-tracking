"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { logout } from "@/app/actions";
import { groupColor } from "@/lib/ui";
import { Avatar } from "./Avatar";

type Props = {
  admin: { name: string; email: string };
  groups: { id: string; name: string; color: string; _count: { members: number } }[];
};

const NAV = [
  { href: "/", label: "ภาพรวม", icon: "◎" },
  { href: "/board", label: "กระดานงาน", icon: "▦" },
  { href: "/groups", label: "กลุ่ม", icon: "◇" },
  { href: "/users", label: "ผู้ใช้", icon: "○" },
];

export function Sidebar({ admin, groups }: Props) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  const item = (active: boolean) =>
    `flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${
      active ? "bg-neutral-200/70 font-medium dark:bg-neutral-800" : "hover:bg-neutral-200/50 dark:hover:bg-neutral-800/60"
    }`;

  return (
    <>
      {/* Mobile top bar */}
      <div className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-neutral-200 bg-white px-4 md:hidden dark:border-neutral-800 dark:bg-neutral-900">
        <button onClick={() => setOpen(true)} aria-label="เปิดเมนู" className="rounded-lg p-2 hover:bg-neutral-100 dark:hover:bg-neutral-800">
          ☰
        </button>
        <span className="font-semibold">Vision Lab</span>
      </div>

      {open && <div className="fixed inset-0 z-40 bg-black/40 md:hidden" onClick={() => setOpen(false)} />}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[260px] flex-col bg-neutral-50 transition-transform md:sticky md:top-0 md:h-dvh md:translate-x-0 dark:bg-neutral-950 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center gap-2 px-4 pb-2 pt-4">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-neutral-900 text-sm text-white dark:bg-white dark:text-neutral-900">👁️</span>
          <span className="font-semibold">Vision Lab</span>
        </div>

        <div className="px-3 py-2">
          <Link href="/board" className="flex items-center gap-2 rounded-lg border border-neutral-200 px-3 py-2 text-sm hover:bg-neutral-200/50 dark:border-neutral-800 dark:hover:bg-neutral-800/60">
            <span className="text-lg leading-none">＋</span> งานใหม่
          </Link>
        </div>

        <nav className="space-y-0.5 px-3">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className={item(isActive(n.href))}>
              <span className="w-4 text-center text-neutral-500">{n.icon}</span>
              {n.label}
            </Link>
          ))}
        </nav>

        <div className="mt-6 flex-1 overflow-y-auto px-3">
          <p className="px-3 pb-2 text-xs font-medium text-neutral-500">กลุ่มทั้งหมด</p>
          <div className="space-y-0.5">
            {groups.map((g) => (
              <Link key={g.id} href={`/groups/${g.id}`} className={item(pathname === `/groups/${g.id}`)}>
                <span className={`h-2 w-2 shrink-0 rounded-full ${groupColor(g.color).dot}`} />
                <span className="flex-1 truncate">{g.name}</span>
                <span className="text-xs text-neutral-400">{g._count.members}</span>
              </Link>
            ))}
            {groups.length === 0 && <p className="px-3 text-sm text-neutral-400">ยังไม่มีกลุ่ม</p>}
          </div>
        </div>

        <div className="border-t border-neutral-200 p-3 dark:border-neutral-800">
          <div className="flex items-center gap-3 rounded-lg px-2 py-2">
            <Avatar name={admin.name} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{admin.name}</p>
              <p className="truncate text-xs text-neutral-500">Admin</p>
            </div>
            <form action={logout}>
              <button title="ออกจากระบบ" className="rounded-lg px-2 py-1 text-xs text-neutral-500 hover:bg-neutral-200 dark:hover:bg-neutral-800">
                ออก
              </button>
            </form>
          </div>
        </div>
      </aside>
    </>
  );
}
