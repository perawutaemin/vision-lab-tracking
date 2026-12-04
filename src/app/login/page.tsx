"use client";

import { useActionState } from "react";
import { Logo } from "@/components/Logo";
import { login } from "./actions";

export default function LoginPage() {
  const [state, action, pending] = useActionState(login, undefined);

  return (
    <main className="flex min-h-dvh items-center justify-center bg-white px-4 dark:bg-neutral-900">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <h1 className="sr-only">Vision Lab Tracking</h1>
          <Logo className="mb-6 h-16 w-auto" priority />
          <p className="text-sm text-neutral-500">เข้าสู่ระบบ</p>
        </div>

        <form action={action} className="space-y-3">
          <input
            name="username"
            type="text"
            required
            autoComplete="username"
            autoCapitalize="none"
            placeholder="ชื่อผู้ใช้"
            className="input h-12 rounded-full px-5"
          />
          <input
            name="password"
            type="password"
            required
            autoComplete="current-password"
            placeholder="รหัสผ่าน"
            className="input h-12 rounded-full px-5"
          />
          {state?.error && <p className="px-2 text-sm text-red-600">{state.error}</p>}
          <button
            disabled={pending}
            className="h-12 w-full rounded-full bg-brand-navy font-medium text-white transition hover:bg-brand-navy/90 disabled:opacity-60 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
          >
            {pending ? "กำลังเข้าสู่ระบบ…" : "เข้าสู่ระบบ"}
          </button>
        </form>
      </div>
    </main>
  );
}
