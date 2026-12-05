"use client";

import { useState, useTransition } from "react";
import { Check, Eye, EyeOff, KeyRound, Loader2 } from "lucide-react";
import { changeMyPassword } from "@/app/actions";
import { Field, Modal } from "./Modal";

function PasswordInput({ value, onChange, placeholder, autoComplete }: { value: string; onChange: (v: string) => void; placeholder?: string; autoComplete: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        type={show ? "text" : "password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        placeholder={placeholder}
        maxLength={128}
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
  );
}

/** Rough strength hint (length + character variety). Advisory only. */
function strength(pw: string) {
  if (!pw) return null;
  const variety = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length;
  const score = (pw.length >= 12 ? 2 : pw.length >= 8 ? 1 : 0) + (variety >= 3 ? 2 : variety >= 2 ? 1 : 0);
  if (score >= 4) return { label: "แข็งแรง", bars: 3, color: "bg-emerald-500" };
  if (score >= 2) return { label: "พอใช้", bars: 2, color: "bg-amber-500" };
  return { label: "อ่อน", bars: 1, color: "bg-red-500" };
}

export function ChangePasswordDialog({ open, onClose, username }: { open: boolean; onClose: () => void; username: string }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, startTransition] = useTransition();

  function close() {
    setCurrent("");
    setNext("");
    setConfirm("");
    setError(null);
    setDone(false);
    onClose();
  }

  function submit() {
    if (!current) return setError("ใส่รหัสผ่านปัจจุบัน");
    if (next.length < 4) return setError("รหัสผ่านใหม่อย่างน้อย 4 ตัวอักษร");
    if (next !== confirm) return setError("ยืนยันรหัสผ่านใหม่ไม่ตรงกัน");
    setError(null);
    startTransition(async () => {
      const res = await changeMyPassword(current, next);
      if (!res.ok) return setError(res.error);
      setDone(true);
    });
  }

  const s = strength(next);
  const mismatch = confirm.length > 0 && confirm !== next;

  return (
    <Modal open={open} onClose={close} locked={pending} title="เปลี่ยนรหัสผ่าน" description={`บัญชี @${username}`} icon={<KeyRound size={20} />}>
      {done ? (
        <div className="space-y-4">
          <p className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">
            <Check size={16} /> เปลี่ยนรหัสผ่านแล้ว ครั้งหน้าใช้รหัสใหม่เข้าสู่ระบบ
          </p>
          <div className="flex justify-end">
            <button onClick={close} className="btn">เสร็จ</button>
          </div>
        </div>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          {/* Hidden username helps password managers update the right entry. */}
          <input type="text" name="username" value={username} autoComplete="username" readOnly hidden />
          <Field label="รหัสผ่านปัจจุบัน" required>
            <PasswordInput value={current} onChange={setCurrent} autoComplete="current-password" />
          </Field>
          <Field label="รหัสผ่านใหม่" hint="อย่างน้อย 4 ตัวอักษร" required>
            <PasswordInput value={next} onChange={setNext} autoComplete="new-password" />
            {s && (
              <span className="mt-1.5 flex items-center gap-2">
                <span className="flex flex-1 gap-1">
                  {[1, 2, 3].map((i) => (
                    <span key={i} className={`h-1 flex-1 rounded-full ${i <= s.bars ? s.color : "bg-neutral-200 dark:bg-neutral-700"}`} />
                  ))}
                </span>
                <span className="text-xs text-neutral-500">{s.label}</span>
              </span>
            )}
          </Field>
          <Field label="ยืนยันรหัสผ่านใหม่" required>
            <PasswordInput value={confirm} onChange={setConfirm} autoComplete="new-password" />
            {mismatch && <span className="mt-1 block text-xs text-red-600">ยังไม่ตรงกับรหัสผ่านใหม่</span>}
          </Field>

          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>}

          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={close} disabled={pending} className="btn-ghost">ยกเลิก</button>
            <button disabled={pending || !current || next.length < 4 || next !== confirm} className="btn">
              {pending ? <Loader2 size={16} className="animate-spin" /> : <KeyRound size={16} />}
              เปลี่ยนรหัสผ่าน
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
