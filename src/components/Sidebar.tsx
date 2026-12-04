"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronsUpDown,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  SquareKanban,
  Users,
  UsersRound,
  X,
  type LucideIcon,
} from "lucide-react";
import { logout } from "@/app/actions";
import { SIDEBAR_COOKIE, groupColor } from "@/lib/ui";
import { Avatar } from "./Avatar";
import { Logo } from "./Logo";

type Props = {
  admin: { name: string; email: string };
  groups: { id: string; name: string; color: string; _count: { members: number } }[];
  counts: { members: number; openTasks: number };
  initialCollapsed: boolean;
};

export function Sidebar({ admin, groups, counts, initialCollapsed }: Props) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [groupsOpen, setGroupsOpen] = useState(true);

  useEffect(() => setMobileOpen(false), [pathname]);
  useEffect(() => {
    document.body.style.overflow = mobileOpen ? "hidden" : "";
  }, [mobileOpen]);

  function toggleCollapsed() {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${SIDEBAR_COOKIE}=${next ? "collapsed" : "open"}; path=/; max-age=31536000; samesite=lax`;
  }

  const nav: { href: string; label: string; icon: LucideIcon; badge?: number }[] = [
    { href: "/", label: "ภาพรวม", icon: LayoutDashboard },
    { href: "/board", label: "กระดานงาน", icon: SquareKanban, badge: counts.openTasks },
    { href: "/groups", label: "กลุ่ม", icon: UsersRound, badge: groups.length },
    { href: "/users", label: "ผู้ใช้", icon: Users, badge: counts.members },
  ];
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`));

  // On mobile the drawer is always expanded.
  const content = (mini: boolean) => (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className={`flex h-16 shrink-0 items-center ${mini ? "justify-center" : "justify-between pl-5 pr-3"}`}>
        {!mini && (
          <Link href="/" aria-label="หน้าแรก" className="rounded-md outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/40">
            <Logo className="h-8 w-auto" priority />
          </Link>
        )}
        <button
          onClick={toggleCollapsed}
          className="hidden h-9 w-9 items-center justify-center rounded-lg text-neutral-500 transition hover:bg-neutral-200/70 hover:text-neutral-900 md:flex dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
          aria-label={mini ? "ขยายเมนู" : "ย่อเมนู"}
          title={mini ? "ขยายเมนู" : "ย่อเมนู"}
        >
          {mini ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
        </button>
        <button
          onClick={() => setMobileOpen(false)}
          className="flex h-9 w-9 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-200/70 md:hidden dark:hover:bg-neutral-800"
          aria-label="ปิดเมนู"
        >
          <X size={18} />
        </button>
      </div>

      {/* Primary action */}
      <div className={mini ? "px-3" : "px-3"}>
        <Link
          href="/board"
          title={mini ? "งานใหม่" : undefined}
          className={`group flex h-10 items-center gap-2 rounded-xl bg-brand-navy text-sm font-medium text-white shadow-sm transition hover:bg-brand-navy/90 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200 ${
            mini ? "w-10 justify-center" : "px-3"
          }`}
        >
          <Plus size={18} className="shrink-0 transition group-hover:rotate-90" />
          {!mini && <span>งานใหม่</span>}
        </Link>
      </div>

      {/* Navigation */}
      <nav className="mt-4 space-y-0.5 px-3" aria-label="เมนูหลัก">
        {nav.map(({ href, label, icon: Icon, badge }) => {
          const active = isActive(href);
          return (
            <Link
              key={href}
              href={href}
              title={mini ? label : undefined}
              aria-current={active ? "page" : undefined}
              className={`relative flex h-10 items-center gap-3 rounded-xl text-sm transition ${mini ? "w-10 justify-center" : "px-3"} ${
                active
                  ? "bg-white font-medium text-neutral-900 shadow-sm ring-1 ring-neutral-200/80 dark:bg-neutral-800 dark:text-white dark:ring-neutral-700"
                  : "text-neutral-600 hover:bg-neutral-200/60 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800/70 dark:hover:text-neutral-100"
              }`}
            >
              <Icon size={18} className={`shrink-0 ${active ? "text-brand-blue" : ""}`} />
              {!mini && <span className="flex-1 truncate">{label}</span>}
              {!mini && badge !== undefined && badge > 0 && (
                <span
                  className={`min-w-6 rounded-full px-1.5 py-0.5 text-center text-[11px] font-medium tabular-nums ${
                    active ? "bg-brand-blue/10 text-brand-blue" : "bg-neutral-200/80 text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400"
                  }`}
                >
                  {badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Groups */}
      <div className="mt-6 min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        {mini ? (
          <div className="flex flex-col items-center gap-1 border-t border-neutral-200 pt-4 dark:border-neutral-800">
            {groups.map((g) => (
              <Link
                key={g.id}
                href={`/groups/${g.id}`}
                title={`${g.name} · ${g._count.members} คน`}
                className={`flex h-10 w-10 items-center justify-center rounded-xl transition hover:bg-neutral-200/60 dark:hover:bg-neutral-800/70 ${
                  pathname === `/groups/${g.id}` ? "bg-white shadow-sm ring-1 ring-neutral-200/80 dark:bg-neutral-800 dark:ring-neutral-700" : ""
                }`}
              >
                <span className={`h-2.5 w-2.5 rounded-full ${groupColor(g.color).dot}`} />
              </Link>
            ))}
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between pl-3 pr-1">
              <button
                onClick={() => setGroupsOpen((o) => !o)}
                aria-expanded={groupsOpen}
                className="flex items-center gap-1 py-1 text-xs font-medium uppercase tracking-wide text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200"
              >
                กลุ่มวิจัย
                <ChevronDown size={14} className={`transition ${groupsOpen ? "" : "-rotate-90"}`} />
              </button>
              <Link
                href="/groups"
                title="จัดการกลุ่ม"
                className="flex h-7 w-7 items-center justify-center rounded-lg text-neutral-400 hover:bg-neutral-200/70 hover:text-neutral-800 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
              >
                <Plus size={15} />
              </Link>
            </div>
            {groupsOpen && (
              <div className="mt-1 space-y-0.5">
                {groups.map((g) => {
                  const active = pathname === `/groups/${g.id}`;
                  return (
                    <Link
                      key={g.id}
                      href={`/groups/${g.id}`}
                      className={`group flex h-9 items-center gap-3 rounded-xl px-3 text-sm transition ${
                        active
                          ? "bg-white font-medium shadow-sm ring-1 ring-neutral-200/80 dark:bg-neutral-800 dark:ring-neutral-700"
                          : "text-neutral-600 hover:bg-neutral-200/60 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800/70 dark:hover:text-neutral-100"
                      }`}
                    >
                      <span className={`h-2 w-2 shrink-0 rounded-full ring-4 ring-transparent transition ${groupColor(g.color).dot}`} />
                      <span className="flex-1 truncate">{g.name}</span>
                      <span className="flex items-center gap-1 text-xs text-neutral-400">
                        <Users size={12} />
                        {g._count.members}
                      </span>
                    </Link>
                  );
                })}
                {groups.length === 0 && (
                  <Link href="/groups" className="block rounded-xl px-3 py-2 text-sm text-neutral-400 hover:bg-neutral-200/60 dark:hover:bg-neutral-800/70">
                    ＋ สร้างกลุ่มแรก
                  </Link>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* Account */}
      <div className="shrink-0 border-t border-neutral-200 p-3 dark:border-neutral-800">
        <AccountMenu admin={admin} mini={mini} />
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-neutral-200 bg-white/80 px-3 backdrop-blur md:hidden dark:border-neutral-800 dark:bg-neutral-900/80">
        <button
          onClick={() => setMobileOpen(true)}
          aria-label="เปิดเมนู"
          className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800"
        >
          <Menu size={20} />
        </button>
        <Link href="/" aria-label="หน้าแรก">
          <Logo className="h-6 w-auto" />
        </Link>
      </header>

      {/* Mobile drawer */}
      <div
        className={`fixed inset-0 z-40 bg-black/30 backdrop-blur-[2px] transition-opacity md:hidden ${
          mobileOpen ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
        onClick={() => setMobileOpen(false)}
      />
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-[280px] bg-neutral-50 shadow-xl transition-transform duration-200 md:hidden dark:bg-neutral-950 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
        aria-hidden={!mobileOpen}
      >
        {content(false)}
      </aside>

      {/* Desktop sidebar */}
      <aside
        className={`sticky top-0 hidden h-dvh shrink-0 border-r border-neutral-200/70 bg-neutral-50 transition-[width] duration-200 md:block dark:border-neutral-800 dark:bg-neutral-950 ${
          collapsed ? "w-[68px]" : "w-[268px]"
        }`}
      >
        {content(collapsed)}
      </aside>
    </>
  );
}

function AccountMenu({ admin, mini }: { admin: Props["admin"]; mini: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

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

  return (
    <div ref={ref} className="relative">
      {open && (
        <div
          role="menu"
          className={`absolute bottom-full z-10 mb-2 w-60 overflow-hidden rounded-2xl border border-neutral-200 bg-white p-1.5 shadow-lg dark:border-neutral-700 dark:bg-neutral-900 ${
            mini ? "left-0" : "inset-x-0 w-auto"
          }`}
        >
          <div className="px-3 py-2">
            <p className="truncate text-sm font-medium">{admin.name}</p>
            <p className="truncate text-xs text-neutral-500">@{admin.email}</p>
          </div>
          <div className="my-1 h-px bg-neutral-100 dark:bg-neutral-800" />
          <form action={logout}>
            <button
              role="menuitem"
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-red-600 transition hover:bg-red-50 dark:hover:bg-red-500/10"
            >
              <LogOut size={16} />
              ออกจากระบบ
            </button>
          </form>
        </div>
      )}
      <button
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        title={mini ? admin.name : undefined}
        className={`flex w-full items-center gap-3 rounded-xl p-1.5 text-left transition hover:bg-neutral-200/60 dark:hover:bg-neutral-800/70 ${
          open ? "bg-neutral-200/60 dark:bg-neutral-800/70" : ""
        } ${mini ? "justify-center" : ""}`}
      >
        <Avatar name={admin.name} />
        {!mini && (
          <>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{admin.name}</p>
              <p className="truncate text-xs text-neutral-500">ผู้ดูแลระบบ</p>
            </div>
            <ChevronsUpDown size={16} className="shrink-0 text-neutral-400" />
          </>
        )}
      </button>
    </div>
  );
}
