"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ConfirmDialog } from "./ConfirmDialog";
import { Download, File, FileArchive, FileSpreadsheet, FileText, Loader2, Paperclip, Trash2, UploadCloud } from "lucide-react";

export type AttachmentInfo = {
  id: string;
  filename: string;
  mimeType: string;
  size: number;
  createdAt: string;
  uploadedBy: string | null;
};

const PREVIEWABLE = new Set(["image/png", "image/jpeg", "image/gif", "image/webp", "image/avif"]);
export const isPreviewableImage = (a: Pick<AttachmentInfo, "mimeType">) => PREVIEWABLE.has(a.mimeType);
export const attachmentUrl = (id: string, download = false) => `/api/attachments/${id}${download ? "?download" : ""}`;

const MAX_BYTES = 20 * 1024 * 1024;

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10 * 1024 ? 1 : 0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

function FileIcon({ mime, name }: { mime: string; name: string }) {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (mime === "application/pdf" || ["doc", "docx", "txt", "md"].includes(ext)) return <FileText size={18} />;
  if (["xls", "xlsx", "csv"].includes(ext)) return <FileSpreadsheet size={18} />;
  if (["zip", "rar", "7z", "tar", "gz"].includes(ext)) return <FileArchive size={18} />;
  return <File size={18} />;
}

export function Attachments({ taskId, attachments, readOnly = false }: { taskId: string; attachments: AttachmentInfo[]; readOnly?: boolean }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<AttachmentInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const images = attachments.filter(isPreviewableImage);
  const files = attachments.filter((a) => !isPreviewableImage(a));

  async function upload(list: FileList | File[]) {
    const picked = [...list];
    if (picked.length === 0) return;
    const big = picked.find((f) => f.size > MAX_BYTES);
    if (big) return setError(`“${big.name}” ใหญ่เกิน 20 MB`);
    setError(null);
    setUploading(true);
    try {
      const body = new FormData();
      picked.forEach((f) => body.append("files", f));
      const res = await fetch(`/api/tasks/${taskId}/attachments`, { method: "POST", body });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setError(data?.error ?? "อัปโหลดไม่สำเร็จ");
        return;
      }
      router.refresh();
    } catch {
      setError("อัปโหลดไม่สำเร็จ ตรวจสอบการเชื่อมต่อแล้วลองใหม่");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function remove(id: string) {
    setDeleting(id);
    try {
      const res = await fetch(attachmentUrl(id), { method: "DELETE" });
      if (!res.ok) setError("ลบไฟล์ไม่สำเร็จ");
      router.refresh();
    } finally {
      setDeleting(null);
    }
  }

  return (
    <section
      className="mt-5"
      onDragOver={(e) => {
        if (readOnly || !e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        setDragOver(false);
        upload(e.dataTransfer.files);
      }}
    >
      <div className="mb-2 flex items-center justify-between">
        <h3 className="flex items-center gap-1.5 text-sm font-medium">
          <Paperclip size={15} />
          ไฟล์แนบ
          {attachments.length > 0 && <span className="text-neutral-400">({attachments.length})</span>}
        </h3>
        {!readOnly && <button type="button" onClick={() => inputRef.current?.click()} disabled={uploading} className="btn-ghost h-8 px-3 text-xs">
          {uploading ? <Loader2 size={14} className="animate-spin" /> : <UploadCloud size={14} />}
          {uploading ? "กำลังอัปโหลด…" : "แนบไฟล์"}
        </button>}
        <input ref={inputRef} type="file" multiple hidden onChange={(e) => e.target.files && upload(e.target.files)} />
      </div>

      {error && <p className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>}

      {attachments.length === 0 && readOnly ? (
        <p className="text-sm text-neutral-400">ไม่มีไฟล์แนบ</p>
      ) : attachments.length === 0 ? (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className={`flex w-full flex-col items-center gap-1 rounded-xl border border-dashed px-4 py-6 text-center text-sm transition ${
            dragOver
              ? "border-brand-blue bg-brand-blue/5 text-brand-blue"
              : "border-neutral-300 text-neutral-500 hover:border-neutral-400 hover:bg-neutral-50 dark:border-neutral-700 dark:hover:bg-neutral-800/50"
          }`}
        >
          <UploadCloud size={22} />
          ลากไฟล์หรือรูปมาวางที่นี่ หรือคลิกเพื่อเลือก
          <span className="text-xs text-neutral-400">สูงสุด 20 MB ต่อไฟล์</span>
        </button>
      ) : (
        <div className={`space-y-3 rounded-xl transition ${dragOver ? "ring-2 ring-brand-blue/40 ring-offset-4 dark:ring-offset-neutral-900" : ""}`}>
          {images.length > 0 && (
            <div className="grid grid-cols-3 gap-2">
              {images.map((a) => (
                <div key={a.id} className="group relative aspect-[4/3] overflow-hidden rounded-xl bg-neutral-100 dark:bg-neutral-800">
                  <a href={attachmentUrl(a.id)} target="_blank" rel="noreferrer" title={a.filename}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={attachmentUrl(a.id)} alt={a.filename} className="h-full w-full object-cover transition group-hover:scale-[1.03]" />
                  </a>
                  <div className="absolute inset-x-0 bottom-0 flex items-center justify-end gap-1 bg-gradient-to-t from-black/60 to-transparent p-1.5 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
                    <a href={attachmentUrl(a.id, true)} title="ดาวน์โหลด" className="rounded-lg bg-white/90 p-1.5 text-neutral-800 hover:bg-white">
                      <Download size={14} />
                    </a>
                    <button type="button" title="ลบไฟล์" hidden={readOnly} disabled={deleting === a.id} onClick={() => setToDelete(a)} className="rounded-lg bg-white/90 p-1.5 text-red-600 hover:bg-white">
                      {deleting === a.id ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {files.length > 0 && (
            <ul className="divide-y divide-neutral-100 rounded-xl border border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
              {files.map((a) => (
                <li key={a.id} className="flex items-center gap-3 px-3 py-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-neutral-100 text-neutral-500 dark:bg-neutral-800">
                    <FileIcon mime={a.mimeType} name={a.filename} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm">{a.filename}</p>
                    <p className="text-xs text-neutral-500">
                      {formatBytes(a.size)}
                      {a.uploadedBy && ` · ${a.uploadedBy}`}
                    </p>
                  </div>
                  <a href={attachmentUrl(a.id, true)} title="ดาวน์โหลด" className="rounded-lg p-2 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 dark:hover:bg-neutral-800 dark:hover:text-neutral-100">
                    <Download size={16} />
                  </a>
                  <button type="button" title="ลบไฟล์" hidden={readOnly} disabled={deleting === a.id} onClick={() => setToDelete(a)} className="rounded-lg p-2 text-neutral-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10">
                    {deleting === a.id ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <ConfirmDialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        onConfirm={async () => {
          if (toDelete) await remove(toDelete.id);
        }}
        title="ลบไฟล์นี้?"
        confirmLabel="ลบไฟล์"
      >
        {toDelete && (
          <p className="truncate">
            {toDelete.filename} <span className="text-xs text-neutral-500">· {formatBytes(toDelete.size)}</span>
          </p>
        )}
      </ConfirmDialog>
    </section>
  );
}
