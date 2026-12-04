"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Loader2, Trash2, UserRound } from "lucide-react";
import { Avatar } from "./Avatar";
import { AvatarCropper } from "./AvatarCropper";
import { Modal } from "./Modal";

type Props = {
  open: boolean;
  onClose: () => void;
  user: { name: string; username: string; avatarUrl: string | null };
};

export function ProfileDialog({ open, onClose, user }: Props) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"upload" | "remove" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null); // object URL being cropped

  useEffect(() => () => {
    if (picked) URL.revokeObjectURL(picked);
  }, [picked]);

  function pick(file: File) {
    if (inputRef.current) inputRef.current.value = "";
    if (!file.type.startsWith("image/")) return setError("กรุณาเลือกไฟล์รูปภาพ");
    setError(null);
    // No size cap: the cropper exports a 400x400 JPEG, so large camera photos are fine.
    setPicked(URL.createObjectURL(file));
  }

  async function upload(jpeg: Blob) {
    setError(null);
    setBusy("upload");
    try {
      const body = new FormData();
      body.append("avatar", jpeg, "avatar.jpg");
      const res = await fetch("/api/profile/avatar", { method: "POST", body });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setError(data?.error ?? "อัปโหลดไม่สำเร็จ");
        return;
      }
      setPicked(null);
      router.refresh();
    } catch {
      setError("อัปโหลดไม่สำเร็จ ตรวจสอบการเชื่อมต่อแล้วลองใหม่");
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    setBusy("remove");
    setError(null);
    try {
      await fetch("/api/profile/avatar", { method: "DELETE" });
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => {
        setPicked(null);
        setError(null);
        onClose();
      }}
      locked={!!busy}
      title={picked ? "ปรับรูปโปรไฟล์" : "โปรไฟล์"}
      description={picked ? "ลากเพื่อเลื่อนรูป ซูมด้วยแถบเลื่อน ล้อเมาส์ หรือนิ้ว" : "เปลี่ยนรูปโปรไฟล์ของคุณ"}
      icon={<UserRound size={20} />}
    >
      {picked ? (
        <>
          <AvatarCropper
            src={picked}
            busy={busy === "upload"}
            onCancel={() => setPicked(null)}
            onConfirm={upload}
            onError={() => {
              setPicked(null);
              setError("เปิดรูปนี้ไม่ได้ ลองใช้ไฟล์ JPG หรือ PNG (รูป HEIC จาก iPhone ให้แปลงเป็น JPG ก่อน)");
            }}
          />
          {error && <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>}
        </>
      ) : (
      <div className="flex flex-col items-center text-center">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={!!busy}
          className="group relative rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/50 focus-visible:ring-offset-2"
          aria-label="เปลี่ยนรูปโปรไฟล์"
        >
          <Avatar name={user.name} src={user.avatarUrl} size="xl" />
          <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/45 text-white opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
            <Camera size={24} />
          </span>
          {busy === "upload" && (
            <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/45 text-white">
              <Loader2 size={24} className="animate-spin" />
            </span>
          )}
        </button>
        <p className="mt-3 font-medium">{user.name}</p>
        <p className="text-sm text-neutral-500">@{user.username}</p>

        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif,image/heic,image/heif"
          hidden
          onChange={(e) => e.target.files?.[0] && pick(e.target.files[0])}
        />

        {error && <p className="mt-4 w-full rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>}

        <div className="mt-6 flex w-full flex-col gap-2 sm:flex-row sm:justify-center">
          <button type="button" onClick={() => inputRef.current?.click()} disabled={!!busy} className="btn">
            <Camera size={16} />
            {user.avatarUrl ? "เปลี่ยนรูป" : "อัปโหลดรูป"}
          </button>
          {user.avatarUrl && (
            <button
              type="button"
              onClick={remove}
              disabled={!!busy}
              className="inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium text-red-600 transition hover:bg-red-50 disabled:opacity-60 dark:hover:bg-red-500/10"
            >
              {busy === "remove" ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
              ลบรูป
            </button>
          )}
        </div>
        <p className="mt-3 text-xs text-neutral-400">เลือกรูปแล้วเลื่อนและซูมให้พอดีวงกลมได้</p>
      </div>
      )}
    </Modal>
  );
}
