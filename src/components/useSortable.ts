"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Vertical drag-to-reorder with pointer events (HTML5 drag & drop is unreliable here).
 * Mouse drags after moving 5px; touch drags after a 250ms long-press so scrolling still works.
 * Items render with `bind(key)`; a click that ends a drag is swallowed so links don't fire.
 */
export function useSortable<T>(items: T[], keyOf: (item: T) => string, onCommit: (keys: string[]) => void) {
  // Only the key order lives in state; item data always comes fresh from props.
  const [order, setOrder] = useState(() => items.map(keyOf));
  const [dragKey, setDragKey] = useState<string | null>(null);
  const byKey = new Map(items.map((it) => [keyOf(it), it]));
  const known = order.filter((k) => byKey.has(k));
  const list = [...known, ...items.map(keyOf).filter((k) => !known.includes(k))].map((k) => byKey.get(k)!);
  const listRef = useRef(list);
  listRef.current = list;
  const suppressClick = useRef(false);

  // A new saved order from the server (another device) wins when not dragging.
  const sig = items.map(keyOf).join("|");
  useEffect(() => {
    if (!dragKey) setOrder(sig.split("|"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  function onPointerDown(e: React.PointerEvent<HTMLElement>, key: string) {
    if (e.button !== 0) return;
    const container = e.currentTarget.parentElement;
    if (!container) return;
    const startX = e.clientX;
    const startY = e.clientY;
    const isTouch = e.pointerType === "touch";
    let dragging = false;
    let armed = !isTouch;
    const startOrder = listRef.current.map(keyOf).join("|");
    const hold = isTouch
      ? window.setTimeout(() => {
          armed = true;
          begin();
        }, 250)
      : 0;

    function begin() {
      dragging = true;
      setDragKey(key);
      if (isTouch) navigator.vibrate?.(10);
    }

    function onMove(ev: PointerEvent) {
      const dist = Math.hypot(ev.clientX - startX, ev.clientY - startY);
      if (!dragging) {
        if (!armed) {
          if (dist > 8) cleanup(); // finger moved before the long-press: it's a scroll
          return;
        }
        if (dist <= 5) return;
        begin();
      }
      // Target slot = how many other items' midpoints are above the pointer.
      const others = [...container!.querySelectorAll<HTMLElement>(":scope > [data-sort-key]")].filter((el) => el.dataset.sortKey !== key);
      const index = others.filter((el) => {
        const r = el.getBoundingClientRect();
        return ev.clientY > r.top + r.height / 2;
      }).length;
      const cur = listRef.current.map(keyOf);
      const from = cur.indexOf(key);
      if (from < 0 || from === index) return;
      const next = [...cur];
      next.splice(from, 1);
      next.splice(index, 0, key);
      setOrder(next);
    }

    function onUp() {
      const wasDragging = dragging;
      cleanup();
      if (!wasDragging) return;
      suppressClick.current = true;
      window.setTimeout(() => (suppressClick.current = false), 0);
      // Commit after React applied the last move.
      requestAnimationFrame(() => {
        const keys = listRef.current.map(keyOf);
        if (keys.join("|") !== startOrder) onCommit(keys);
      });
    }

    function blockScroll(ev: TouchEvent) {
      if (dragging) ev.preventDefault();
    }

    function cleanup() {
      window.clearTimeout(hold);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", cleanup);
      window.removeEventListener("touchmove", blockScroll);
      dragging = false;
      setDragKey(null);
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", cleanup);
    window.addEventListener("touchmove", blockScroll, { passive: false });
  }

  const bind = (key: string) => ({
    "data-sort-key": key,
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => onPointerDown(e, key),
    onClickCapture: (e: React.MouseEvent) => {
      if (suppressClick.current) {
        e.preventDefault();
        e.stopPropagation();
        suppressClick.current = false;
      }
    },
    // Native link dragging would fight ours.
    draggable: false,
  });

  return { list, dragKey, bind };
}

/** Put items in the saved order; anything new keeps its default place at the end. */
export function applyOrder<T>(items: T[], keyOf: (item: T) => string, order: string[] | undefined) {
  if (!order?.length) return items;
  const rank = new Map(order.map((k, i) => [k, i]));
  return [...items].sort((a, b) => (rank.get(keyOf(a)) ?? Infinity) - (rank.get(keyOf(b)) ?? Infinity));
}
