"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Crown, Eye, EyeOff, Loader2, ShieldCheck } from "lucide-react";
import { setUserRole } from "@/app/actions";
import { USER_ROLES, groupColor, type UserRoleKey } from "@/lib/ui";
import { Modal } from "./Modal";
import { Select } from "./Select";

const ROLE_DOT: Record<UserRoleKey, string> = {
  student: "bg-neutral-400",
  sub: "bg-brand-blue",
  main: "bg-amber-500",
};

type Props = {
  user: {
    id: string;
    name: string;
    username: string;
    /** Groups they belong to, and whether they're ผู้ดูแลย่อย of each. */
    groups: { id: string; name: string; color: string; isAdmin: boolean }[];
  };
  current: UserRoleKey;
  /** Your own role can't be changed here (prevents locking yourself out). */
  isSelf: boolean;
  className?: string;
  /** Explain under the dropdown why it's disabled for yourself (off in dense lists). */
  showSelfHint?: boolean;
};

/**
 * Change a user's role straight from a dropdown. นิสิต ↔ ผู้ดูแลย่อย apply immediately;
 * promoting to ผู้ดูแลหลัก asks for a login password first.
 */
export function RoleSelect({ user, current, isSelf, className = "w-40", showSelfHint = false }: Props) {
  const router = useRouter();
  const [value, setValue] = useState<UserRoleKey>(current);
  const [error, setError] = useState<string | null>(null);
  const [askPassword, setAskPassword] = useState(false);
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [askGroups, setAskGroups] = useState(false);
  const [adminOf, setAdminOf] = useState<string[]>([]);
  const hasGroups = user.groups.length > 0;
  const [pending, startTransition] = useTransition();

  useEffect(() => setValue(current), [current]);
  useEffect(() => {
    if (!error) return;
    const t = window.setTimeout(() => setError(null), 5000);
    return () => window.clearTimeout(t);
  }, [error]);

  function apply(next: UserRoleKey, opts: { password?: string; groupIds?: string[] } = {}) {
    setValue(next);
    setError(null);
    startTransition(async () => {
      const res = await setUserRole(user.id, next, opts);
      if (!res.ok) {
        setValue(current); // snap back
        setError(res.error);
        return;
      }
      setAskPassword(false);
      setAskGroups(false);
      setPassword("");
      router.refresh();
    });
  }

  function onChange(v: string) {
    const next = v as UserRoleKey;
    if (next === value) return;
    if (next === "main" && current !== "main") {
      setAskPassword(true);
      return;
    }
    if (next === "sub") {
      // One group: obvious. Several: ask which ones they should look after.
      if (user.groups.length === 1) return apply("sub", { groupIds: [user.groups[0].id] });
      setAdminOf(user.groups.filter((g) => g.isAdmin).map((g) => g.id));
      setAskGroups(true);
      return;
    }
    apply(next);
  }

  return (
    <div className={`relative ${className}`}>
      <Select
        value={value}
        onChange={onChange}
        disabled={isSelf || pending}
        aria-label={`บทบาทของ ${user.name}`}
        searchable={false}
        options={USER_ROLES.map((r) => ({
          value: r.key,
          label: r.label,
          dot: ROLE_DOT[r.key],
          disabled: r.key === "sub" && !hasGroups,
          hint: r.key === "sub" && !hasGroups ? "ต้องมีกลุ่ม" : undefined,
        }))}
      />
      {pending && <Loader2 size={14} className="absolute right-8 top-1/2 -translate-y-1/2 animate-spin text-neutral-400" />}
      {isSelf && showSelfHint && <p className="mt-1 text-[11px] text-neutral-400">เปลี่ยนบทบาทตัวเองไม่ได้</p>}
      {error && (
        <p role="alert" className="absolute right-0 top-full z-10 mt-1 w-64 rounded-lg bg-red-50 px-2.5 py-1.5 text-xs text-red-700 shadow-sm dark:bg-red-500/15 dark:text-red-300">
          {error}
        </p>
      )}

      <Modal
        open={askPassword}
        onClose={() => {
          setAskPassword(false);
          setPassword("");
        }}
        locked={pending}
        title="ตั้งเป็นผู้ดูแลหลัก"
        description={`${user.name} จะดูแลทุกกลุ่มและเข้าสู่ระบบได้`}
        icon={<Crown size={20} />}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (password.length >= 4) apply("main", { password });
          }}
        >
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">ตั้งรหัสผ่านเข้าสู่ระบบ</span>
            <div className="relative">
              <input
                type={showPw ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                placeholder="อย่างน้อย 4 ตัวอักษร"
                className="input h-10 pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                aria-label={showPw ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
                className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
              >
                {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </label>
          <p className="mt-1.5 text-xs text-neutral-500">
            ชื่อผู้ใช้สำหรับเข้าระบบ: <span className="font-medium text-neutral-700 dark:text-neutral-300">{user.username}</span>
            {hasGroups && ` · จะออกจาก ${user.groups.length} กลุ่มที่อยู่ เพราะผู้ดูแลหลักดูแลทุกกลุ่ม`}
          </p>
          {error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>}
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" onClick={() => setAskPassword(false)} disabled={pending} className="btn-ghost">ยกเลิก</button>
            <button disabled={pending || password.length < 4} className="btn">{pending ? "กำลังบันทึก…" : "ตั้งเป็นผู้ดูแลหลัก"}</button>
          </div>
        </form>
      </Modal>

      <Modal
        open={askGroups}
        onClose={() => setAskGroups(false)}
        locked={pending}
        title="เป็นผู้ดูแลย่อยของกลุ่มไหน?"
        description={`${user.name} อยู่ ${user.groups.length} กลุ่ม เลือกกลุ่มที่จะให้ช่วยดูแล`}
        icon={<ShieldCheck size={20} />}
      >
        <div className="space-y-1.5">
          {user.groups.map((g) => {
            const on = adminOf.includes(g.id);
            return (
              <button
                key={g.id}
                type="button"
                role="checkbox"
                aria-checked={on}
                onClick={() => setAdminOf((ids) => (on ? ids.filter((x) => x !== g.id) : [...ids, g.id]))}
                className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm transition ${
                  on ? "border-brand-blue bg-brand-blue/5 ring-1 ring-brand-blue" : "border-neutral-200 hover:bg-neutral-50 dark:border-neutral-700 dark:hover:bg-neutral-800/60"
                }`}
              >
                <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${on ? "border-brand-blue bg-brand-blue text-white" : "border-neutral-300 dark:border-neutral-600"}`}>
                  {on && <Check size={12} strokeWidth={3} />}
                </span>
                <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${groupColor(g.color).dot}`} />
                <span className="flex-1 truncate">{g.name}</span>
              </button>
            );
          })}
        </div>
        {error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={() => setAskGroups(false)} disabled={pending} className="btn-ghost">ยกเลิก</button>
          <button type="button" disabled={pending || adminOf.length === 0} onClick={() => apply("sub", { groupIds: adminOf })} className="btn">
            {pending ? "กำลังบันทึก…" : `ตั้งเป็นผู้ดูแลย่อย · ${adminOf.length} กลุ่ม`}
          </button>
        </div>
      </Modal>
    </div>
  );
}
