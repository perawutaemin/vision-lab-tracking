"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Eye, EyeOff, UserCog } from "lucide-react";
import { setUserRole } from "@/app/actions";
import { USER_ROLES, avatarUrl, type UserRoleKey } from "@/lib/ui";
import { Avatar } from "./Avatar";
import { RoleBadge } from "./GroupRoles";
import { Modal } from "./Modal";

type Props = {
  user: { id: string; name: string; email: string; avatarKey: string | null; groupName: string | null };
  current: UserRoleKey;
  /** The signed-in admin can't change their own role (avoids locking themselves out). */
  isSelf: boolean;
};

export function ChangeRoleButton({ user, current, isSelf }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<UserRoleKey>(current);
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const needsPassword = target === "main" && current !== "main";
  const changed = target !== current;

  function close() {
    setOpen(false);
    setTarget(current);
    setPassword("");
    setError(null);
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        disabled={isSelf}
        title={isSelf ? "เปลี่ยนบทบาทของตัวเองไม่ได้" : undefined}
        className="btn-ghost disabled:cursor-not-allowed disabled:opacity-50"
      >
        <UserCog size={16} />
        เปลี่ยนบทบาท
      </button>
      <Modal open={open} onClose={close} locked={pending} title="เปลี่ยนบทบาท" description={`เลือกบทบาทใหม่ให้ ${user.name}`} icon={<UserCog size={20} />}>
        <div role="radiogroup" aria-label="บทบาท" className="space-y-1.5">
          {USER_ROLES.map((r) => {
            const selected = target === r.key;
            const disabled = r.key === "sub" && !user.groupName && current !== "sub";
            return (
              <button
                key={r.key}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={disabled}
                onClick={() => {
                  setTarget(r.key);
                  setError(null);
                }}
                className={`flex w-full items-start gap-3 rounded-xl border px-3 py-3 text-left transition disabled:cursor-not-allowed disabled:opacity-50 ${
                  selected
                    ? "border-brand-blue bg-brand-blue/5 ring-1 ring-brand-blue"
                    : "border-neutral-200 enabled:hover:border-neutral-300 enabled:hover:bg-neutral-50 dark:border-neutral-700 dark:enabled:hover:bg-neutral-800/60"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <RoleBadge role={r.key} />
                    {r.key === current && <span className="text-xs text-neutral-400">บทบาทปัจจุบัน</span>}
                  </div>
                  <p className="mt-1 text-xs text-neutral-500">
                    {r.key === "sub" && user.groupName ? `ช่วยดูแลกลุ่ม ${user.groupName}` : r.description}
                    {disabled && " (ยังไม่มีกลุ่ม)"}
                  </p>
                </div>
                <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${selected ? "bg-brand-blue text-white" : "border border-neutral-300 dark:border-neutral-600"}`}>
                  {selected && <Check size={13} strokeWidth={3} />}
                </span>
              </button>
            );
          })}
        </div>

        {needsPassword && (
          <div className="mt-4">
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
              เข้าสู่ระบบด้วยชื่อผู้ใช้ <span className="font-medium text-neutral-700 dark:text-neutral-300">{user.email}</span> และรหัสนี้
              {user.groupName && ` · จะออกจากกลุ่ม ${user.groupName} เพราะผู้ดูแลหลักดูแลทุกกลุ่ม`}
            </p>
          </div>
        )}

        {changed && (
          <div className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl border border-neutral-200 bg-neutral-50 p-4 dark:border-neutral-700 dark:bg-neutral-800/50">
            <Avatar name={user.name} src={avatarUrl(user.avatarKey)} size="sm" />
            <span className="mr-1 text-sm font-medium">{user.name}</span>
            <RoleBadge role={current} />
            <ArrowRight size={14} className="text-neutral-400" />
            <RoleBadge role={target} />
            {current === "main" && <p className="w-full text-xs text-neutral-500">จะเข้าสู่ระบบไม่ได้อีก</p>}
          </div>
        )}

        {error && <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>}

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={close} disabled={pending} className="btn-ghost">ยกเลิก</button>
          <button
            type="button"
            disabled={pending || !changed || (needsPassword && password.length < 4)}
            onClick={() =>
              startTransition(async () => {
                const res = await setUserRole(user.id, target, needsPassword ? password : undefined);
                if (!res.ok) return setError(res.error);
                close();
                router.refresh();
              })
            }
            className="btn"
          >
            {pending ? "กำลังบันทึก…" : "ยืนยันเปลี่ยนบทบาท"}
          </button>
        </div>
      </Modal>
    </>
  );
}
