"use client";

import { useEffect } from "react";
import { RotateCw, TriangleAlert } from "lucide-react";

/** Shown instead of Next's bare "Application error" when something on a page throws. */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => console.error(error), [error]);

  return (
    <div className="mx-auto mt-16 max-w-md text-center">
      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300">
        <TriangleAlert size={22} />
      </span>
      <h1 className="mt-4 text-lg font-semibold">มีบางอย่างผิดพลาด</h1>
      <p className="mt-1 text-sm text-neutral-500">ระบบอาจเพิ่งอัปเดต ลองโหลดหน้านี้ใหม่อีกครั้ง</p>
      <div className="mt-6 flex justify-center gap-2">
        <button onClick={() => reset()} className="btn-ghost">ลองอีกครั้ง</button>
        <button onClick={() => window.location.reload()} className="btn">
          <RotateCw size={16} /> โหลดใหม่
        </button>
      </div>
    </div>
  );
}
