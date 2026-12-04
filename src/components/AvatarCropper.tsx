"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Minus, Move, Plus, RotateCcw } from "lucide-react";

const VIEW = 256; // on-screen crop square (px)
const OUTPUT = 400; // exported avatar size (px)
const MAX_ZOOM = 4;

type Props = {
  src: string; // object URL of the picked image
  busy?: boolean;
  onCancel: () => void;
  onConfirm: (jpeg: Blob) => void;
  /** The browser couldn't decode the file (e.g. HEIC on Chrome). */
  onError?: () => void;
};

/** Drag to move, slider / wheel / pinch to zoom; exports a square JPEG of what's inside the circle. */
export function AvatarCropper({ src, busy, onCancel, onConfirm, onError }: Props) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinchStart = useRef<{ dist: number; zoom: number } | null>(null);
  const viewRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const image = new Image();
    image.onload = () => setImg(image);
    image.onerror = () => onError?.();
    image.src = src;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  // Scale at zoom 1 = image just covers the square.
  const base = img ? Math.max(VIEW / img.naturalWidth, VIEW / img.naturalHeight) : 1;
  const w = img ? img.naturalWidth * base * zoom : VIEW;
  const h = img ? img.naturalHeight * base * zoom : VIEW;

  const clamp = useCallback(
    (o: { x: number; y: number }, z = zoom) => {
      if (!img) return o;
      const cw = img.naturalWidth * base * z;
      const ch = img.naturalHeight * base * z;
      const mx = Math.max(0, (cw - VIEW) / 2);
      const my = Math.max(0, (ch - VIEW) / 2);
      return { x: Math.min(mx, Math.max(-mx, o.x)), y: Math.min(my, Math.max(-my, o.y)) };
    },
    [img, base, zoom],
  );

  function applyZoom(next: number) {
    const z = Math.min(MAX_ZOOM, Math.max(1, next));
    // Keep the point under the center steady while zooming.
    setOffset((o) => clamp({ x: (o.x * z) / zoom, y: (o.y * z) / zoom }, z));
    setZoom(z);
  }

  // Wheel zoom (non-passive so the page doesn't scroll).
  useEffect(() => {
    const el = viewRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      applyZoom(zoom * Math.exp(-e.deltaY * 0.0015));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  });

  function onPointerDown(e: React.PointerEvent) {
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // pointer already released; dragging still works without capture
    }
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinchStart.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), zoom };
    }
    setDragging(true);
  }

  function onPointerMove(e: React.PointerEvent) {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const cur = { x: e.clientX, y: e.clientY };
    pointers.current.set(e.pointerId, cur);
    if (pointers.current.size === 2 && pinchStart.current) {
      const [a, b] = [...pointers.current.values()];
      applyZoom((pinchStart.current.zoom * Math.hypot(a.x - b.x, a.y - b.y)) / pinchStart.current.dist);
    } else if (pointers.current.size === 1) {
      setOffset((o) => clamp({ x: o.x + cur.x - prev.x, y: o.y + cur.y - prev.y }));
    }
  }

  function onPointerUp(e: React.PointerEvent) {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinchStart.current = null;
    if (pointers.current.size === 0) setDragging(false);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    const step = e.shiftKey ? 20 : 5;
    const moves: Record<string, [number, number]> = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    if (moves[e.key]) {
      e.preventDefault();
      const [dx, dy] = moves[e.key];
      setOffset((o) => clamp({ x: o.x + dx, y: o.y + dy }));
    } else if (e.key === "+" || e.key === "=") applyZoom(zoom + 0.1);
    else if (e.key === "-") applyZoom(zoom - 0.1);
  }

  function reset() {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  }

  function exportJpeg() {
    if (!img) return;
    const k = OUTPUT / VIEW;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = OUTPUT;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, OUTPUT, OUTPUT);
    ctx.imageSmoothingQuality = "high";
    const left = VIEW / 2 + offset.x - w / 2;
    const top = VIEW / 2 + offset.y - h / 2;
    ctx.drawImage(img, left * k, top * k, w * k, h * k);
    canvas.toBlob((b) => b && onConfirm(b), "image/jpeg", 0.9);
  }

  return (
    <div className="flex flex-col items-center">
      <div
        ref={viewRef}
        tabIndex={0}
        role="application"
        aria-label="ลากเพื่อเลื่อนรูป ใช้ลูกศรเลื่อน และ + / − เพื่อซูม"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown}
        className={`relative touch-none select-none overflow-hidden rounded-2xl bg-neutral-900 outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/50 focus-visible:ring-offset-2 ${
          dragging ? "cursor-grabbing" : "cursor-grab"
        }`}
        style={{ width: VIEW, height: VIEW }}
      >
        {img ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt=""
            draggable={false}
            className="pointer-events-none absolute left-1/2 top-1/2 max-w-none"
            style={{ width: w, height: h, transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))` }}
          />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-neutral-400">กำลังโหลดรูป…</div>
        )}
        {/* Circle mask: dim outside, thin ring at the edge */}
        <div className="pointer-events-none absolute inset-0 rounded-full shadow-[0_0_0_9999px_rgba(0,0,0,0.55)]" />
        <div className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-white/80" />
        {!dragging && img && zoom === 1 && offset.x === 0 && offset.y === 0 && (
          <span className="pointer-events-none absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-black/60 px-2.5 py-1 text-xs text-white">
            <Move size={12} /> ลากเพื่อเลื่อน
          </span>
        )}
      </div>

      <div className="mt-4 flex w-full max-w-[256px] items-center gap-2">
        <button type="button" onClick={() => applyZoom(zoom - 0.2)} disabled={zoom <= 1} aria-label="ซูมออก" className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 disabled:opacity-40 dark:hover:bg-neutral-800">
          <Minus size={16} />
        </button>
        <input
          type="range"
          min={1}
          max={MAX_ZOOM}
          step={0.01}
          value={zoom}
          onChange={(e) => applyZoom(Number(e.target.value))}
          aria-label="ซูม"
          className="h-1.5 flex-1 cursor-pointer accent-brand-blue"
        />
        <button type="button" onClick={() => applyZoom(zoom + 0.2)} disabled={zoom >= MAX_ZOOM} aria-label="ซูมเข้า" className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 disabled:opacity-40 dark:hover:bg-neutral-800">
          <Plus size={16} />
        </button>
      </div>
      <button type="button" onClick={reset} className="mt-1 inline-flex items-center gap-1 text-xs text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200">
        <RotateCcw size={12} /> รีเซ็ต
      </button>

      <div className="mt-5 flex w-full justify-end gap-2">
        <button type="button" onClick={onCancel} disabled={busy} className="btn-ghost">ยกเลิก</button>
        <button type="button" onClick={exportJpeg} disabled={busy || !img} className="btn">
          {busy ? "กำลังบันทึก…" : "บันทึกรูป"}
        </button>
      </div>
    </div>
  );
}
