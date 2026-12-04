"use client";

import { useActionState } from "react";
import { login } from "./actions";

export default function LoginPage() {
  const [state, action, pending] = useActionState(login, undefined);

  return (
    <main className="flex min-h-dvh items-center justify-center bg-white px-4 dark:bg-neutral-900">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-neutral-900 text-xl text-white dark:bg-white dark:text-neutral-900">
            👁️
          </div>
          <h1 className="text-2xl font-semibold text-neutral-900 dark:text-neutral-100">Vision Lab Tracking</h1>
          <p className="mt-1 text-sm text-neutral-500">เข้าสู่ระบบสำหรับอาจารย์</p>
        </div>

        <form action={action} className="space-y-3">
          <input
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="อีเมล"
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
            className="h-12 w-full rounded-full bg-neutral-900 font-medium text-white transition hover:bg-neutral-700 disabled:opacity-60 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
          >
            {pending ? "กำลังเข้าสู่ระบบ…" : "เข้าสู่ระบบ"}
          </button>
        </form>
      </div>
    </main>
  );
}
