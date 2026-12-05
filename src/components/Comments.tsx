"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Download, File as FileIcon, Loader2, MessageSquare, Paperclip, Send, Trash2, X } from "lucide-react";
import { addComment, deleteComment } from "@/app/actions";
import { relativeTime } from "@/lib/ui";
import { splitMentions, stripMentions } from "@/lib/mentions";
import type { Person } from "./AssigneePicker";
import { attachmentUrl, formatBytes, isPreviewableImage } from "./Attachments";
import { Avatar } from "./Avatar";
import { ConfirmDialog } from "./ConfirmDialog";

type CommentFile = { id: string; filename: string; mimeType: string; size: number };

export type CommentInfo = {
  id: string;
  content: string;
  createdAt: string;
  user: { id: string; name: string; avatarKey: string | null } | null;
  attachments: CommentFile[];
};

const avatarSrc = (key: string | null | undefined) => (key ? `/api/avatars/${key}` : null);
const MAX_BYTES = 20 * 1024 * 1024;
const MAX_FILES = 10;

function CommentFiles({ files }: { files: CommentFile[] }) {
  if (files.length === 0) return null;
  const images = files.filter(isPreviewableImage);
  const others = files.filter((f) => !isPreviewableImage(f));
  return (
    <div className="mt-1.5 space-y-1.5">
      {images.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {images.map((f) => (
            <a key={f.id} href={attachmentUrl(f.id)} target="_blank" rel="noreferrer" title={f.filename} className="block overflow-hidden rounded-lg border border-neutral-200 dark:border-neutral-700">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={attachmentUrl(f.id)} alt={f.filename} loading="lazy" className="h-24 max-w-[12rem] object-cover transition hover:opacity-90" />
            </a>
          ))}
        </div>
      )}
      {others.map((f) => (
        <a
          key={f.id}
          href={attachmentUrl(f.id, true)}
          className="flex max-w-sm items-center gap-2 rounded-lg border border-neutral-200 px-2.5 py-1.5 text-sm transition hover:bg-neutral-50 dark:border-neutral-700 dark:hover:bg-neutral-800/60"
        >
          <FileIcon size={15} className="shrink-0 text-neutral-400" />
          <span className="min-w-0 flex-1 truncate">{f.filename}</span>
          <span className="shrink-0 text-xs text-neutral-400">{formatBytes(f.size)}</span>
          <Download size={14} className="shrink-0 text-neutral-400" />
        </a>
      ))}
    </div>
  );
}

/** Comment text with @mentions shown as blue chips (yours highlighted). */
function CommentText({ content, meId }: { content: string; meId: string }) {
  return (
    <>
      {splitMentions(content).map((p, i) =>
        p.type === "text" ? (
          <span key={i}>{p.text}</span>
        ) : (
          <span
            key={i}
            className={`rounded px-0.5 font-medium ${p.id === meId ? "bg-brand-blue/15 text-brand-blue" : "text-brand-blue"}`}
          >
            @{p.name}
          </span>
        ),
      )}
    </>
  );
}

/** The "@query" being typed right before the caret, if any. */
function mentionQuery(text: string, caret: number) {
  const m = /(?:^|\s)@([^\s@]{0,30})$/.exec(text.slice(0, caret));
  return m ? { query: m[1], start: caret - m[1].length - 1 } : null;
}

/** Comment thread on a card: list + composer (text, files, pasted screenshots, @mentions). */
export function Comments({
  taskId,
  comments,
  me,
  people = [],
  readOnly = false,
}: {
  taskId: string;
  comments: CommentInfo[];
  me: { id: string; name: string; avatarKey: string | null; isAdmin: boolean };
  /** Who can be @mentioned (people on this board). */
  people?: Person[];
  readOnly?: boolean;
}) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [deleting, setDeleting] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<CommentInfo | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  // @mention picker
  const [mq, setMq] = useState<{ query: string; start: number } | null>(null);
  const [mIndex, setMIndex] = useState(0);
  const picked = useRef(new Map<string, string>()); // shown name → user id
  const matches = mq
    ? people.filter((p) => p.id !== me.id && p.name.toLowerCase().includes(mq.query.toLowerCase())).slice(0, 6)
    : [];

  function updateMention(value: string, caret: number) {
    const next = mentionQuery(value, caret);
    setMq(next);
    if (next?.query !== mq?.query) setMIndex(0);
  }

  function pickMention(p: Person) {
    if (!mq) return;
    const el = textRef.current;
    const caret = el?.selectionStart ?? text.length;
    const insert = `@${p.name} `;
    const next = text.slice(0, mq.start) + insert + text.slice(caret);
    picked.current.set(p.name, p.id);
    setText(next);
    setMq(null);
    requestAnimationFrame(() => {
      el?.focus();
      const pos = mq.start + insert.length;
      el?.setSelectionRange(pos, pos);
    });
  }

  /** "@Name" for people picked from the list → stored token @[Name](id). Longest names first. */
  function encodeMentions(value: string) {
    let out = value;
    [...picked.current.entries()]
      .sort((a, b) => b[0].length - a[0].length)
      .forEach(([name, id]) => {
        out = out.split(`@${name}`).join(`@[${name}](${id})`);
      });
    return out;
  }
  // One preview URL per picked image, released when the list changes.
  const previews = useMemo(() => files.map((f) => (f.type.startsWith("image/") ? URL.createObjectURL(f) : null)), [files]);
  useEffect(() => () => previews.forEach((u) => u && URL.revokeObjectURL(u)), [previews]);

  function addFiles(list: FileList | File[]) {
    const picked = [...list].filter((f) => f.size > 0);
    const big = picked.find((f) => f.size > MAX_BYTES);
    if (big) return setError(`“${big.name}” ใหญ่เกิน 20 MB`);
    setError(null);
    setFiles((fs) => [...fs, ...picked].slice(0, MAX_FILES));
  }

  function send() {
    const content = text.trim();
    if (!content && files.length === 0) return;
    setError(null);
    startTransition(async () => {
      const res = await addComment(taskId, encodeMentions(content), files.length > 0);
      if (!res.ok) return setError(res.error);
      if (files.length) {
        const body = new FormData();
        body.append("commentId", res.id);
        files.forEach((f) => body.append("files", f));
        const up = await fetch(`/api/tasks/${taskId}/attachments`, { method: "POST", body });
        if (!up.ok) {
          const data = await up.json().catch(() => null);
          setError(`ส่งความคิดเห็นแล้ว แต่แนบไฟล์ไม่สำเร็จ: ${data?.error ?? "ลองใหม่"}`);
        }
      }
      setText("");
      setFiles([]);
      picked.current.clear();
      router.refresh();
    });
  }

  const canSend = (text.trim().length > 0 || files.length > 0) && !pending;

  return (
    <section className="mt-6">
      <h3 className="mb-3 flex items-center gap-1.5 text-sm font-medium">
        <MessageSquare size={15} />
        ความคิดเห็น
        {comments.length > 0 && <span className="text-neutral-400">({comments.length})</span>}
      </h3>

      <ul className="space-y-3">
        {comments.map((c) => {
          const mine = c.user?.id === me.id;
          return (
            <li key={c.id} className="group flex gap-2.5">
              <Avatar name={c.user?.name ?? "?"} src={avatarSrc(c.user?.avatarKey)} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="flex items-baseline gap-2 text-xs">
                  <span className="font-medium text-neutral-800 dark:text-neutral-200">{c.user?.name ?? "ผู้ใช้ที่ถูกลบ"}</span>
                  <span className="text-neutral-400">{relativeTime(c.createdAt)}</span>
                  {(mine || me.isAdmin) && !readOnly && (
                    <button
                      type="button"
                      disabled={deleting === c.id}
                      onClick={() => setToDelete(c)}
                      title="ลบความคิดเห็น"
                      className="ml-auto rounded p-0.5 text-neutral-400 opacity-0 transition hover:text-red-600 focus:opacity-100 group-hover:opacity-100"
                    >
                      {deleting === c.id ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
                    </button>
                  )}
                </p>
                {c.content && (
                  <p className="mt-0.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
                    <CommentText content={c.content} meId={me.id} />
                  </p>
                )}
                <CommentFiles files={c.attachments} />
              </div>
            </li>
          );
        })}
      </ul>

      {/* Composer */}
      {readOnly ? (
        comments.length === 0 && <p className="text-sm text-neutral-400">ไม่มีความคิดเห็น</p>
      ) : (
      <div className="mt-3 flex items-start gap-2.5">
        <Avatar name={me.name} src={avatarSrc(me.avatarKey)} size="sm" />
        <div
          onDragOver={(e) => {
            if (!e.dataTransfer.types.includes("Files")) return;
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            if (!e.dataTransfer.files.length) return;
            e.preventDefault();
            setDragOver(false);
            addFiles(e.dataTransfer.files);
          }}
          className={`relative min-w-0 flex-1 rounded-xl border transition focus-within:border-brand-blue focus-within:ring-2 focus-within:ring-brand-blue/20 ${
            dragOver ? "border-brand-blue bg-brand-blue/5" : "border-neutral-200 dark:border-neutral-700"
          }`}
        >
          {/* @mention suggestions */}
          {mq && matches.length > 0 && (
            <ul role="listbox" aria-label="เลือกคนที่จะกล่าวถึง" className="absolute bottom-full left-0 z-20 mb-1 w-64 overflow-hidden rounded-xl border border-neutral-200 bg-white p-1 shadow-lg dark:border-neutral-700 dark:bg-neutral-900">
              {matches.map((p, i) => (
                <li key={p.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={i === mIndex}
                    onMouseDown={(e) => {
                      e.preventDefault(); // keep focus in the textarea
                      pickMention(p);
                    }}
                    onMouseEnter={() => setMIndex(i)}
                    className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm ${i === mIndex ? "bg-neutral-100 dark:bg-neutral-800" : ""}`}
                  >
                    <Avatar name={p.name} src={avatarSrc(p.avatarKey)} size="sm" />
                    <span className="truncate">{p.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <textarea
            ref={textRef}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              updateMention(e.target.value, e.target.selectionStart);
            }}
            onSelect={(e) => updateMention(e.currentTarget.value, e.currentTarget.selectionStart)}
            onBlur={() => setMq(null)}
            onKeyDown={(e) => {
              if (mq && matches.length > 0 && !e.nativeEvent.isComposing) {
                if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                  e.preventDefault();
                  setMIndex((i) => (i + (e.key === "ArrowDown" ? 1 : matches.length - 1)) % matches.length);
                  return;
                }
                if (e.key === "Enter" || e.key === "Tab") {
                  e.preventDefault();
                  pickMention(matches[mIndex] ?? matches[0]);
                  return;
                }
                if (e.key === "Escape") {
                  e.preventDefault();
                  e.stopPropagation(); // close the list, not the card panel
                  setMq(null);
                  return;
                }
              }
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send();
              }
            }}
            onPaste={(e) => {
              // Paste screenshots / copied files straight into the comment.
              const pasted = [...e.clipboardData.files];
              if (pasted.length) {
                e.preventDefault();
                addFiles(pasted.map((f, i) => (f.name && f.name !== "image.png" ? f : new File([f], `รูปที่วาง-${Date.now()}-${i + 1}.png`, { type: f.type }))));
              }
            }}
            rows={1}
            maxLength={3000}
            placeholder="เขียนความคิดเห็น… พิมพ์ @ เพื่อกล่าวถึง วางรูปหรือลากไฟล์มาได้"
            className="block max-h-40 min-h-9 w-full resize-y bg-transparent px-3 py-2 text-sm outline-none placeholder:text-neutral-400"
          />

          {files.length > 0 && (
            <ul className="flex flex-wrap gap-1.5 px-2 pb-1">
              {files.map((f, i) => (
                <li key={i} className="flex max-w-[14rem] items-center gap-1.5 rounded-lg bg-neutral-100 py-1 pl-1 pr-1.5 text-xs dark:bg-neutral-800">
                  {previews[i] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={previews[i]!} alt="" className="h-7 w-7 rounded object-cover" />
                  ) : (
                    <FileIcon size={14} className="ml-1 text-neutral-400" />
                  )}
                  <span className="min-w-0 truncate">{f.name}</span>
                  <button type="button" onClick={() => setFiles((fs) => fs.filter((_, j) => j !== i))} aria-label={`เอา ${f.name} ออก`} className="rounded p-0.5 text-neutral-400 hover:text-red-600">
                    <X size={12} />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="flex items-center justify-between px-1.5 pb-1.5">
            <input ref={fileInput} type="file" multiple hidden onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = ""; }} />
            <button type="button" onClick={() => fileInput.current?.click()} title="แนบไฟล์หรือรูป" aria-label="แนบไฟล์หรือรูป" className="rounded-lg p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 dark:hover:bg-neutral-800 dark:hover:text-neutral-200">
              <Paperclip size={16} />
            </button>
            <button type="button" onClick={send} disabled={!canSend} className="btn h-7 px-3 text-xs disabled:opacity-40">
              {pending ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
              ส่ง
            </button>
          </div>
        </div>
      </div>
      )}
      {error && <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>}

      <ConfirmDialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        onConfirm={async () => {
          if (!toDelete) return;
          setDeleting(toDelete.id);
          await deleteComment(toDelete.id);
          setDeleting(null);
          router.refresh();
        }}
        title="ลบความคิดเห็นนี้?"
        description={toDelete?.attachments.length ? `ไฟล์ที่แนบในความคิดเห็น ${toDelete.attachments.length} ไฟล์จะถูกลบด้วย การลบนี้ย้อนกลับไม่ได้` : undefined}
        confirmLabel="ลบความคิดเห็น"
      >
        {toDelete && (
          <>
            <p className="text-xs text-neutral-500">{toDelete.user?.name ?? "ผู้ใช้ที่ถูกลบ"}</p>
            <p className="mt-0.5 line-clamp-3 whitespace-pre-wrap">{stripMentions(toDelete.content) || `(ไฟล์ ${toDelete.attachments.length} ไฟล์)`}</p>
          </>
        )}
      </ConfirmDialog>
    </section>
  );
}
