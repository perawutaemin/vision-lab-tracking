"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, MessageSquare, Send, Trash2 } from "lucide-react";
import { addComment, deleteComment } from "@/app/actions";
import { relativeTime } from "@/lib/ui";
import { Avatar } from "./Avatar";

export type CommentInfo = {
  id: string;
  content: string;
  createdAt: string;
  user: { id: string; name: string; avatarKey: string | null } | null;
};

const avatarSrc = (key: string | null | undefined) => (key ? `/api/avatars/${key}` : null);

/** Comment thread on a card: list + composer. */
export function Comments({ taskId, comments, me }: { taskId: string; comments: CommentInfo[]; me: { id: string; name: string; avatarKey: string | null; isAdmin: boolean } }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [deleting, setDeleting] = useState<string | null>(null);

  function send() {
    const content = text.trim();
    if (!content) return;
    setError(null);
    startTransition(async () => {
      const res = await addComment(taskId, content);
      if (!res.ok) return setError(res.error);
      setText("");
      router.refresh();
    });
  }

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
                  {(mine || me.isAdmin) && (
                    <button
                      type="button"
                      disabled={deleting === c.id}
                      onClick={() => {
                        setDeleting(c.id);
                        startTransition(async () => {
                          await deleteComment(c.id);
                          setDeleting(null);
                          router.refresh();
                        });
                      }}
                      title="ลบความคิดเห็น"
                      className="ml-auto rounded p-0.5 text-neutral-400 opacity-0 transition hover:text-red-600 focus:opacity-100 group-hover:opacity-100"
                    >
                      {deleting === c.id ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
                    </button>
                  )}
                </p>
                <p className="mt-0.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">{c.content}</p>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="mt-3 flex items-start gap-2.5">
        <Avatar name={me.name} src={avatarSrc(me.avatarKey)} size="sm" />
        <div className="min-w-0 flex-1 rounded-xl border border-neutral-200 focus-within:border-brand-blue focus-within:ring-2 focus-within:ring-brand-blue/20 dark:border-neutral-700">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send();
              }
            }}
            rows={1}
            maxLength={3000}
            placeholder="เขียนความคิดเห็น… (Enter ส่ง · Shift+Enter ขึ้นบรรทัด)"
            className="block max-h-40 min-h-9 w-full resize-y bg-transparent px-3 py-2 text-sm outline-none placeholder:text-neutral-400"
          />
          {text.trim() && (
            <div className="flex justify-end px-2 pb-2">
              <button type="button" onClick={send} disabled={pending} className="btn h-7 px-3 text-xs">
                {pending ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                ส่ง
              </button>
            </div>
          )}
        </div>
      </div>
      {error && <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>}
    </section>
  );
}
