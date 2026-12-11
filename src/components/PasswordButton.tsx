"use client";

import { useState, useTransition } from "react";
import { Eye, EyeOff, KeyRound } from "lucide-react";
import { setPassword } from "@/app/actions";
import { Field, Modal } from "./Modal";

/** ผู้ดูแลหลัก sets or resets someone's login password. */
export function PasswordButton({ user, hasPassword, compact }: { user: { id: string; name: string; username: string }; hasPassword: boolean; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [password, setPw] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  function close() {
    setOpen(false);
    setPw("");
    setError(null);
    setSaved(false);
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className={compact ? "btn-ghost h-9 shrink-0 px-2.5 text-sm" : "btn-ghost"}
        title={compact ? `${hasPassword ? "รีเซ็ตรหัสผ่าน" : "ตั้งรหัสผ่าน"} ${user.name}` : undefined}
      >
        <KeyRound size={16} />
        <span className={compact ? "hidden sm:inline" : undefined}>{hasPassword ? "รีเซ็ตรหัสผ่าน" : "ตั้งรหัสผ่าน"}</span>
      </button>
      <Modal open={open} onClose={close} locked={pending} title={hasPassword ? "รีเซ็ตรหัสผ่าน" : "ตั้งรหัสผ่าน"} description={`${user.name} เข้าสู่ระบบด้วย ${user.username}`} icon={<KeyRound size={20} />}>
        {saved ? (
          <div className="space-y-4">
            <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">บันทึกรหัสผ่านแล้ว แจ้งรหัสนี้ให้เจ้าของบัญชีทราบ</p>
            <div className="flex justify-end">
              <button onClick={close} className="btn">เสร็จ</button>
            </div>
          </div>
        ) : (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              startTransition(async () => {
                const res = await setPassword(user.id, password);
                if (!res.ok) return setError(res.error);
                setSaved(true);
              });
            }}
          >
            <Field label="รหัสผ่านใหม่" required>
              <div className="relative">
                <input
                  type={show ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPw(e.target.value)}
                  required
                  minLength={4}
                  autoComplete="new-password"
                  placeholder="อย่างน้อย 4 ตัวอักษร"
                  className="input h-10 pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShow((v) => !v)}
                  aria-label={show ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
                  className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
                >
                  {show ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </Field>
            {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={close} disabled={pending} className="btn-ghost">ยกเลิก</button>
              <button disabled={pending || password.length < 4} className="btn">{pending ? "กำลังบันทึก…" : "บันทึกรหัสผ่าน"}</button>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
