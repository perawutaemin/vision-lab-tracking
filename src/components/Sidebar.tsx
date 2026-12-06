"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronsUpDown,
  GripVertical,
  LayoutDashboard,
  Megaphone,
  KeyRound,
  LogOut,
  UserRound,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Users,
  UsersRound,
  X,
  type LucideIcon, ListTodo } from "lucide-react";
import { logout, saveSidebarOrder, type SidebarOrder } from "@/app/actions";
import { applyOrder, useSortable } from "./useSortable";
import { SIDEBAR_COOKIE, groupColor } from "@/lib/ui";
import { Avatar } from "./Avatar";
import { ProfileDialog } from "./ProfileDialog";
import { ChangePasswordDialog } from "./ChangePasswordDialog";
import { Logo } from "./Logo";

type Props = {
  admin: { name: string; username: string; avatarUrl: string | null; roleLabel: string };
  /** ผู้ดูแลหลัก: shows the users menu. */
  isAdmin: boolean;
  groups: { id: string; name: string; color: string; memberCount: number }[];
  counts: { members: number; unreadAnnouncements: number };
  initialCollapsed: boolean;
  /** This user's saved drag & drop order. */
  order?: SidebarOrder;
  /** Shown at the right of the mobile top bar (e.g. the notification bell). */
  mobileHeaderRight?: React.ReactNode;
};

export function Sidebar({ admin, isAdmin, groups, counts, initialCollapsed, order, mobileHeaderRight }: Props) {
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

  const nav: { href: string; label: string; icon: LucideIcon; badge?: number; alert?: boolean }[] = [
    { href: "/", label: "Dashboard", icon: LayoutDashboard },
    { href: "/my-tasks", label: "งานของฉัน", icon: ListTodo },
    { href: "/announcements", label: "ประกาศ", icon: Megaphone, badge: counts.unreadAnnouncements, alert: true },
    { href: "/groups", label: "กลุ่มวิจัย", icon: UsersRound },
    ...(isAdmin ? [{ href: "/users", label: "ผู้ใช้", icon: Users }] : []),
  ];
  // Drag & drop to reorder the menu and the group list (saved per user).
  const navSort = useSortable(applyOrder(nav, (n) => n.href, order?.nav), (n) => n.href, (keys) => void saveSidebarOrder("nav", keys));
  const groupSort = useSortable(applyOrder(groups, (g) => g.id, order?.groups), (g) => g.id, (keys) => void saveSidebarOrder("groups", keys));
  const dragging = (key: string, active: string | null) =>
    active === key ? "z-10 cursor-grabbing bg-white opacity-90 shadow-lg ring-2 ring-brand-blue/40 dark:bg-neutral-800" : "";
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

      {/* Navigation */}
      <nav className="mt-2 space-y-0.5 px-3" aria-label="เมนูหลัก">
        {navSort.list.map(({ href, label, icon: Icon, badge, alert }) => {
          const active = isActive(href);
          return (
            <Link
              key={href}
              href={href}
              {...navSort.bind(href)}
              title={mini ? label : undefined}
              aria-current={active ? "page" : undefined}
              className={`group/item relative flex h-10 select-none items-center gap-3 rounded-xl text-sm transition ${mini ? "w-10 justify-center" : "px-3"} ${dragging(href, navSort.dragKey)} ${
                active
                  ? "bg-white font-medium text-neutral-900 shadow-sm ring-1 ring-neutral-200/80 dark:bg-neutral-800 dark:text-white dark:ring-neutral-700"
                  : "text-neutral-600 hover:bg-neutral-200/60 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800/70 dark:hover:text-neutral-100"
              }`}
            >
              <Icon size={18} className={`shrink-0 ${active ? "text-brand-blue" : ""}`} />
              {/* Unread dot on the icon when the rail is collapsed */}
              {mini && alert && !!badge && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-brand-blue ring-2 ring-neutral-50 dark:ring-neutral-950" />}
              {!mini && <span className="flex-1 truncate">{label}</span>}
              {/* Unread announcements: a dot, no number */}
              {!mini && alert && !!badge && <span aria-label="มีประกาศใหม่" className="h-2 w-2 shrink-0 rounded-full bg-brand-blue" />}
              {!mini && <DragHandle active={navSort.dragKey === href} />}
            </Link>
          );
        })}
      </nav>

      {/* Groups */}
      <div className="mt-6 min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        {mini ? (
          <div className="flex flex-col items-center gap-1 border-t border-neutral-200 pt-4 dark:border-neutral-800">
            {groupSort.list.map((g) => (
              <Link
                key={g.id}
                href={`/groups/${g.id}`}
                {...groupSort.bind(g.id)}
                title={`${g.name} · ${g.memberCount} คน`}
                className={`flex h-10 w-10 select-none items-center justify-center rounded-xl transition hover:bg-neutral-200/60 dark:hover:bg-neutral-800/70 ${dragging(g.id, groupSort.dragKey)} ${
                  pathname === `/groups/${g.id}` ? "bg-white shadow-sm ring-1 ring-neutral-200/80 dark:bg-neutral-800 dark:ring-neutral-700" : ""
                }`}
              >
                <span className={`h-2.5 w-2.5 rounded-full ${groupColor(g.color).dot}`} />
              </Link>
            ))}
          </div>
        ) : (
          <>
            <button
              onClick={() => setGroupsOpen((o) => !o)}
              aria-expanded={groupsOpen}
              className="flex w-full items-center justify-between rounded-lg px-3 py-1 text-xs font-medium text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200"
            >
              รายชื่อกลุ่ม
              <ChevronDown size={14} className={`transition ${groupsOpen ? "" : "-rotate-90"}`} />
            </button>
            {groupsOpen && (
              <div className="mt-1 space-y-0.5">
                {groupSort.list.map((g) => {
                  const active = pathname === `/groups/${g.id}`;
                  return (
                    <Link
                      key={g.id}
                      href={`/groups/${g.id}`}
                      {...groupSort.bind(g.id)}
                      className={`group/item flex h-9 select-none items-center gap-3 rounded-xl px-3 text-sm transition ${dragging(g.id, groupSort.dragKey)} ${
                        active
                          ? "bg-white font-medium shadow-sm ring-1 ring-neutral-200/80 dark:bg-neutral-800 dark:ring-neutral-700"
                          : "text-neutral-600 hover:bg-neutral-200/60 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800/70 dark:hover:text-neutral-100"
                      }`}
                    >
                      <span className={`h-2 w-2 shrink-0 rounded-full ring-4 ring-transparent transition ${groupColor(g.color).dot}`} />
                      <span className="flex-1 truncate">{g.name}</span>
                      <DragHandle active={groupSort.dragKey === g.id} />
                    </Link>
                  );
                })}
                {groups.length === 0 && <p className="px-3 py-2 text-sm text-neutral-400">ยังไม่มีกลุ่ม</p>}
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
        <div className="ml-auto">{mobileHeaderRight}</div>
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
  const [profileOpen, setProfileOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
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
          <div className="flex items-center gap-3 px-3 py-2">
            <Avatar name={admin.name} src={admin.avatarUrl} />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{admin.name}</p>
              <p className="truncate text-xs text-neutral-500">@{admin.username}</p>
            </div>
          </div>
          <div className="my-1 h-px bg-neutral-100 dark:bg-neutral-800" />
          <button
            role="menuitem"
            onClick={() => {
              setOpen(false);
              setProfileOpen(true);
            }}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm transition hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            <UserRound size={16} />
            แก้ไขโปรไฟล์
          </button>
          <button
            role="menuitem"
            onClick={() => {
              setOpen(false);
              setPasswordOpen(true);
            }}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm transition hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            <KeyRound size={16} />
            เปลี่ยนรหัสผ่าน
          </button>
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
        <Avatar name={admin.name} src={admin.avatarUrl} />
        {!mini && (
          <>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{admin.name}</p>
              <p className="truncate text-xs text-neutral-500">{admin.roleLabel}</p>
            </div>
            <ChevronsUpDown size={16} className="shrink-0 text-neutral-400" />
          </>
        )}
      </button>
      <ProfileDialog open={profileOpen} onClose={() => setProfileOpen(false)} user={admin} />
      <ChangePasswordDialog open={passwordOpen} onClose={() => setPasswordOpen(false)} username={admin.username} />
    </div>
  );
}

/** ⋮⋮ grip shown on hover: tells people the item can be dragged to reorder. */
function DragHandle({ active }: { active: boolean }) {
  return (
    <span
      aria-hidden
      title="ลากเพื่อจัดลำดับ"
      className={`-mr-1.5 flex shrink-0 cursor-grab items-center text-neutral-400 transition group-hover/item:opacity-100 [@media(hover:none)]:opacity-60 ${active ? "cursor-grabbing opacity-100" : "opacity-0"}`}
    >
      <GripVertical size={14} />
    </span>
  );
}
