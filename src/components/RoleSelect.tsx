"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { setUserRole } from "@/app/actions";
import { USER_ROLES, type UserRoleKey } from "@/lib/ui";
import { Select } from "./Select";

const ROLE_DOT: Record<UserRoleKey, string> = { student: "bg-neutral-400", lead: "bg-violet-500", main: "bg-amber-500" };

type Props = {
  user: { id: string; name: string };
  current: UserRoleKey;
  /** Your own role can't be changed here (prevents locking yourself out). */
  isSelf: boolean;
  className?: string;
  showSelfHint?: boolean;
};

/** System role straight from a dropdown: นิสิต · หัวหน้าโปรเจ็ค (can create groups) · ผู้ดูแลหลัก. Applies immediately. */
export function RoleSelect({ user, current, isSelf, className = "w-40", showSelfHint = false }: Props) {
  const router = useRouter();
  const [value, setValue] = useState<UserRoleKey>(current);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => setValue(current), [current]);
  useEffect(() => {
    if (!error) return;
    const t = window.setTimeout(() => setError(null), 5000);
    return () => window.clearTimeout(t);
  }, [error]);

  return (
    <div className={`relative ${className}`}>
      <Select
        value={value}
        disabled={isSelf || pending}
        aria-label={`บทบาทของ ${user.name}`}
        searchable={false}
        onChange={(v) => {
          const next = v as UserRoleKey;
          if (next === value) return;
          setValue(next);
          setError(null);
          startTransition(async () => {
            const res = await setUserRole(user.id, next);
            if (!res.ok) {
              setValue(current);
              setError(res.error);
              return;
            }
            router.refresh();
          });
        }}
        options={USER_ROLES.map((r) => ({ value: r.key, label: r.label, dot: ROLE_DOT[r.key] }))}
      />
      {pending && <Loader2 size={14} className="absolute right-8 top-1/2 -translate-y-1/2 animate-spin text-neutral-400" />}
      {isSelf && showSelfHint && <p className="mt-1 text-[11px] text-neutral-400">เปลี่ยนบทบาทตัวเองไม่ได้</p>}
      {error && (
        <p role="alert" className="absolute right-0 top-full z-10 mt-1 w-64 rounded-lg bg-red-50 px-2.5 py-1.5 text-xs text-red-700 shadow-sm dark:bg-red-500/15 dark:text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}
