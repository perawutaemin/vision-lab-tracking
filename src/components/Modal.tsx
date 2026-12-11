"use client";

import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

type Props = {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
  /** Prevent closing (e.g. while saving). */
  locked?: boolean;
  wide?: boolean;
  /** Red icon for destructive confirmations. */
  danger?: boolean;
};

export function Modal({ open, onClose, title, description, icon, children, locked, wide, danger }: Props) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  // Parents pass a new onClose every render; keep the latest in a ref so the
  // open effect (which focuses the first field) runs only when the dialog opens.
  const onCloseRef = useRef(onClose);
  const lockedRef = useRef(locked);
  onCloseRef.current = onClose;
  lockedRef.current = locked;

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !lockedRef.current && onCloseRef.current();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    // Focus the first field (autoFocus is unreliable inside portals).
    requestAnimationFrame(() => panelRef.current?.querySelector<HTMLElement>("input, textarea, button[aria-haspopup]")?.focus());
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      previouslyFocused?.focus?.();
    };
  }, [open]);

  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 backdrop-blur-[2px] sm:items-center" onMouseDown={(e) => e.target === e.currentTarget && !locked && onClose()}>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`card max-h-[92dvh] w-full overflow-y-auto p-6 shadow-2xl animate-in ${wide ? "max-w-lg" : "max-w-md"}`}
      >
        <div className="mb-5 flex items-start gap-3">
          {icon && (
            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                danger ? "bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400" : "bg-brand-blue/10 text-brand-blue"
              }`}
            >
              {icon}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-lg font-semibold">{title}</h2>
            {description && <p className="mt-0.5 text-sm text-neutral-500">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={locked}
            aria-label="ปิด"
            className="-mr-2 -mt-2 rounded-lg p-2 text-neutral-400 transition hover:bg-neutral-100 hover:text-neutral-700 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
          >
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function Field({ label, hint, required, children }: { label: string; hint?: string; required?: boolean; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-baseline justify-between text-sm font-medium">
        <span>
          {label}
          {required && (
            <span className="ml-0.5 text-red-600" aria-hidden>
              *
            </span>
          )}
        </span>
        {hint && <span className="text-xs font-normal text-neutral-400">{hint}</span>}
      </span>
      {children}
    </label>
  );
}
