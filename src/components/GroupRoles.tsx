"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Crown, GraduationCap, ShieldCheck, Star, User } from "lucide-react";
import { setMemberRole } from "@/app/actions";
import { GROUP_ROLE_LABEL, groupBadge, type BadgeRole, type GroupRoleKey } from "@/lib/ui";
import { Select } from "./Select";


const BADGES: Record<BadgeRole, { label: string; icon: typeof Crown; cls: string }> = {
  main: { label: "ผู้ดูแลหลัก", icon: Crown, cls: "bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300" },
  sub: { label: "ผู้ดูแลย่อย", icon: ShieldCheck, cls: "bg-teal-50 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300" },
  lead: { label: "หัวหน้าโปรเจ็ค", icon: Star, cls: "bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300" },
  deputy: { label: "รองหัวหน้า", icon: ShieldCheck, cls: "bg-brand-blue/10 text-brand-blue dark:text-blue-300" },
  member: { label: "สมาชิก", icon: User, cls: "bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300" },
  student: { label: "นิสิต", icon: GraduationCap, cls: "bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300" },
};

export function RoleBadge({ role }: { role: BadgeRole }) {
  const b = BADGES[role];
  const Icon = b.icon;
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${b.cls}`}>
      <Icon size={12} />
      {b.label}
    </span>
  );
}


const DOT: Record<GroupRoleKey, string> = { LEAD: "bg-violet-500", DEPUTY: "bg-brand-blue", MEMBER: "bg-neutral-400" };

/**
 * Role inside one group. The ผู้ดูแลหลัก or the group's หัวหน้าโปรเจ็ค can switch others between
 * รองหัวหน้า and สมาชิก; with `canMakeLead` (ผู้ดูแลหลัก) หัวหน้าโปรเจ็ค is offered too. The current
 * หัวหน้า is a fixed badge (change it by making someone else หัวหน้า).
 */
export function GroupRoleSelect({
  userId,
  groupId,
  current,
  canEdit,
  canMakeLead = false,
  className = "w-40",
}: {
  userId: string;
  groupId: string;
  current: GroupRoleKey;
  canEdit: boolean;
  canMakeLead?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const [value, setValue] = useState<GroupRoleKey>(current);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => setValue(current), [current]);
  useEffect(() => {
    if (!error) return;
    const t = window.setTimeout(() => setError(null), 5000);
    return () => window.clearTimeout(t);
  }, [error]);

  if (!canEdit || current === "LEAD") return <RoleBadge role={groupBadge(current)} />;

  return (
    <div className={`relative ${className}`}>
      <Select
        value={value}
        disabled={pending}
        searchable={false}
        aria-label="บทบาทในกลุ่ม"
        onChange={(v) => {
          const next = v as GroupRoleKey;
          if (next === value) return;
          setValue(next);
          setError(null);
          startTransition(async () => {
            const res = await setMemberRole(userId, groupId, next);
            if (!res.ok) {
              setValue(current);
              setError(res.error);
              return;
            }
            router.refresh();
          });
        }}
        options={(canMakeLead ? (["LEAD", "DEPUTY", "MEMBER"] as const) : (["DEPUTY", "MEMBER"] as const)).map((k) => ({ value: k, label: GROUP_ROLE_LABEL[k], dot: DOT[k] }))}
      />
      {error && (
        <p role="alert" className="absolute right-0 top-full z-10 mt-1 w-64 rounded-lg bg-red-50 px-2.5 py-1.5 text-xs text-red-700 shadow-sm dark:bg-red-500/15 dark:text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}
