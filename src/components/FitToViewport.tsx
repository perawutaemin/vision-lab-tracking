"use client";

import { useEffect, useRef } from "react";

/**
 * On wide screens, sizes its box to exactly the space left below it in the window so the page
 * itself never scrolls (children scroll inside). Below `minWidth` it does nothing.
 */
export function FitToViewport({ children, className = "", bottomGap = 32, minWidth = 1024 }: { children: React.ReactNode; className?: string; bottomGap?: number; minWidth?: number }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      if (window.innerWidth < minWidth) {
        el.style.height = "";
        return;
      }
      const top = el.getBoundingClientRect().top + window.scrollY;
      el.style.height = `${Math.max(360, window.innerHeight - top - bottomGap)}px`;
    };
    fit();
    window.addEventListener("resize", fit);
    // Header above can change height (fonts loading, wrapping), so re-fit when the page reflows.
    const ro = new ResizeObserver(fit);
    ro.observe(document.body);
    return () => {
      window.removeEventListener("resize", fit);
      ro.disconnect();
    };
  }, [bottomGap, minWidth]);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
