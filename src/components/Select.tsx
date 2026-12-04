"use client";

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search } from "lucide-react";
import { Avatar } from "./Avatar";

export type SelectOption = {
  value: string;
  label: string;
  /** Tailwind bg class for a colored dot, e.g. "bg-blue-500". */
  dot?: string;
  /** Show an avatar with this name's initials. */
  avatar?: string;
  /** Muted text on the right of the option. */
  hint?: string;
  /** Shown but not selectable. */
  disabled?: boolean;
};

type Props = {
  options: SelectOption[];
  /** Form field name; renders a hidden input so it works in plain <form>s and server actions. */
  name?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  /** Submit the surrounding form when the value changes (filters). */
  submitOnChange?: boolean;
  /** Show a search box; defaults to on when there are more than 7 options. */
  searchable?: boolean;
  size?: "md" | "lg";
  className?: string;
  "aria-label"?: string;
};

export function Select({
  options,
  name,
  value: controlled,
  defaultValue = "",
  onChange,
  placeholder = "เลือก…",
  disabled,
  required,
  submitOnChange,
  searchable,
  size = "md",
  className = "",
  "aria-label": ariaLabel,
}: Props) {
  const [internal, setInternal] = useState(defaultValue);
  const value = controlled ?? internal;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<{ left: number; width: number; top?: number; bottom?: number } | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const hiddenRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  const showSearch = searchable ?? options.length > 7;
  const selected = options.find((o) => o.value === value);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter((o) => o.label.toLowerCase().includes(q) || o.hint?.toLowerCase().includes(q)) : options;
  }, [options, query]);

  // Open: pick direction, reset search, highlight the current value.
  useLayoutEffect(() => {
    if (!open) return;
    place();
    setQuery("");
    setActive(Math.max(0, options.findIndex((o) => o.value === value)));
    if (showSearch) requestAnimationFrame(() => searchRef.current?.focus());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // The panel is portaled to <body> with fixed positioning so scroll containers (e.g. the Kanban board) can't clip it.
  function place() {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const below = window.innerHeight - rect.bottom;
    const up = below < 300 && rect.top > below;
    setPos({
      left: Math.min(rect.left, window.innerWidth - Math.max(rect.width, 200) - 8),
      width: rect.width,
      ...(up ? { bottom: window.innerHeight - rect.top + 6 } : { top: rect.bottom + 6 }),
    });
  }

  useEffect(() => {
    if (!open) return;
    const inside = (t: EventTarget | null) => rootRef.current?.contains(t as Node) || panelRef.current?.contains(t as Node);
    const onDown = (e: MouseEvent) => !inside(e.target) && setOpen(false);
    const onScroll = (e: Event) => !inside(e.target) && place();
    document.addEventListener("mousedown", onDown);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", place);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", place);
    };
  }, [open]);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  function choose(option: SelectOption) {
    if (option.disabled) return;
    if (controlled === undefined) setInternal(option.value);
    onChange?.(option.value);
    setOpen(false);
    buttonRef.current?.focus();
    if (submitOnChange) {
      // Let the hidden input update before submitting.
      requestAnimationFrame(() => hiddenRef.current?.form?.requestSubmit());
    }
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (disabled) return;
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(filtered.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (filtered[active]) choose(filtered[active]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation(); // don't also close a surrounding dialog
      setOpen(false);
      buttonRef.current?.focus();
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  }

  const height = size === "lg" ? "h-10 rounded-full px-4" : "h-9 rounded-xl px-3";

  return (
    <div ref={rootRef} className={`relative ${className}`} onKeyDown={onKeyDown}>
      {name && <input ref={hiddenRef} type="hidden" name={name} value={value} />}
      {/* Native required validation for the hidden value */}
      {required && (
        <input
          tabIndex={-1}
          aria-hidden
          required
          value={value}
          onChange={() => {}}
          onInvalid={() => setOpen(true)}
          className="pointer-events-none absolute inset-0 opacity-0"
        />
      )}

      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={ariaLabel}
        className={`relative flex w-full items-center gap-2 border bg-white text-left text-sm transition dark:bg-neutral-800 ${height} ${
          open
            ? "border-brand-blue ring-2 ring-brand-blue/20"
            : "border-neutral-300 hover:border-neutral-400 dark:border-neutral-700 dark:hover:border-neutral-500"
        } disabled:cursor-not-allowed disabled:opacity-60`}
      >
        {selected ? (
          <>
            <OptionIcon option={selected} />
            <span className="flex-1 truncate">{selected.label}</span>
          </>
        ) : (
          <span className="flex-1 truncate text-neutral-400">{placeholder}</span>
        )}
        <ChevronDown size={16} className={`shrink-0 text-neutral-400 transition ${open ? "rotate-180" : ""}`} />
      </button>

      {open && pos && createPortal(
        <div
          ref={panelRef}
          style={{ position: "fixed", left: pos.left, top: pos.top, bottom: pos.bottom, minWidth: Math.max(pos.width, 200) }}
          className="z-[60] max-w-[calc(100vw-16px)] overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-xl shadow-neutral-900/10 animate-in dark:border-neutral-700 dark:bg-neutral-900"
        >
          {showSearch && (
            <div className="flex items-center gap-2 border-b border-neutral-100 px-3 dark:border-neutral-800">
              <Search size={15} className="shrink-0 text-neutral-400" />
              <input
                ref={searchRef}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActive(0);
                }}
                placeholder="ค้นหา…"
                className="h-10 w-full bg-transparent text-sm outline-none placeholder:text-neutral-400"
              />
            </div>
          )}
          <ul ref={listRef} id={listId} role="listbox" className="max-h-64 overflow-y-auto p-1.5">
            {filtered.map((o, i) => {
              const isSelected = o.value === value;
              return (
                <li
                  key={o.value || "__empty"}
                  data-index={i}
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setActive(i)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => choose(o)}
                  aria-disabled={o.disabled || undefined}
                  className={`flex select-none items-center gap-2.5 whitespace-nowrap rounded-xl px-2.5 py-2 text-sm transition-colors ${
                    o.disabled ? "cursor-not-allowed opacity-45" : "cursor-pointer"
                  } ${i === active && !o.disabled ? "bg-neutral-100 dark:bg-neutral-800" : ""} ${isSelected ? "font-medium" : ""} ${o.value === "" ? "text-neutral-500" : ""}`}
                >
                  <OptionIcon option={o} />
                  <span className="flex-1 truncate">{o.label}</span>
                  {o.hint && <span className="text-xs text-neutral-400">{o.hint}</span>}
                  <Check size={16} className={`shrink-0 text-brand-blue ${isSelected ? "opacity-100" : "opacity-0"}`} />
                </li>
              );
            })}
            {filtered.length === 0 && <li className="px-3 py-6 text-center text-sm text-neutral-400">ไม่พบรายการ</li>}
          </ul>
        </div>,
        document.body,
      )}
    </div>
  );
}

function OptionIcon({ option }: { option: SelectOption }) {
  if (option.avatar) return <Avatar name={option.avatar} size="sm" />;
  if (option.dot) return <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${option.dot}`} />;
  return null;
}
