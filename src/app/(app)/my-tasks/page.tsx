import Link from "next/link";
import { CalendarDays, CheckCircle2, ChevronDown, MessageSquare } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { visibleGroupIds } from "@/lib/permissions";
import { STATUSES, groupColor } from "@/lib/ui";
import { todayStr } from "@/lib/daily";
import { dueLabel, dueStatus, dueTone, type DueKind } from "@/lib/due";
import { taskHref } from "@/lib/activity";
import { PageHeader } from "@/components/PageHeader";
import { ChecklistProgress } from "@/components/Checklist";

export const metadata = { title: "งานของฉัน" };

type Row = Awaited<ReturnType<typeof load>>[number];

async function load(userId: string, ids: string[] | "all", done: boolean) {
  return prisma.task.findMany({
    where: {
      assignees: { some: { id: userId } },
      status: done ? "DONE" : { not: "DONE" },
      group: { closedAt: null, ...(ids === "all" ? {} : { id: { in: ids } }) },
    },
    orderBy: done ? { updatedAt: "desc" } : [{ dueDate: "asc" }, { createdAt: "asc" }],
    take: done ? 10 : 300,
    select: {
      id: true,
      title: true,
      status: true,
      dueDate: true,
      groupId: true,
      group: { select: { name: true, color: true } },
      checklist: { select: { done: true } },
      _count: { select: { comments: true } },
    },
  });
}

const SECTIONS: { key: DueKind | "none"; label: string; tone: string }[] = [
  { key: "overdue", label: "เลยกำหนด", tone: "text-red-600 dark:text-red-400" },
  { key: "today", label: "วันนี้", tone: "text-amber-700 dark:text-amber-400" },
  { key: "tomorrow", label: "พรุ่งนี้", tone: "text-amber-700 dark:text-amber-400" },
  { key: "soon", label: "ภายใน 7 วัน", tone: "" },
  { key: "later", label: "ภายหลัง", tone: "" },
  { key: "none", label: "ไม่มีกำหนดส่ง", tone: "text-neutral-500" },
];

function TaskRow({ t, today }: { t: Row; today: string }) {
  const st = STATUSES.find((s) => s.key === t.status);
  return (
    <li>
      <Link
        href={taskHref(t.groupId, t.id) ?? "#"}
        className="flex items-center gap-3 rounded-xl px-3 py-2.5 transition hover:bg-neutral-50 dark:hover:bg-neutral-800/50"
      >
        <span className={`h-2 w-2 shrink-0 rounded-full ${st?.dot ?? "bg-neutral-300"}`} title={st?.label} />
        <span className="min-w-0 flex-1">
          <span className={`block truncate text-sm ${t.status === "DONE" ? "text-neutral-400 line-through" : ""}`}>{t.title}</span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-500">
            {t.group && (
              <span className="inline-flex items-center gap-1">
                <span className={`h-1.5 w-1.5 rounded-full ${groupColor(t.group.color).dot}`} />
                {t.group.name}
              </span>
            )}
            <span>{st?.label}</span>
            <ChecklistProgress items={t.checklist} />
            {t._count.comments > 0 && (
              <span className="inline-flex items-center gap-0.5">
                <MessageSquare size={12} />
                {t._count.comments}
              </span>
            )}
          </span>
        </span>
        {t.dueDate && (
          <span className={`inline-flex shrink-0 items-center gap-1 text-xs ${dueTone(t.dueDate, t.status, today)}`}>
            <CalendarDays size={12} />
            {dueLabel(t.dueDate, t.status, today)}
          </span>
        )}
      </Link>
    </li>
  );
}

export default async function MyTasksPage() {
  const me = await requireUser();
  const ids = await visibleGroupIds(me);
  const [open, done] = await Promise.all([load(me.id, ids, false), load(me.id, ids, true)]);
  const today = todayStr();

  const bucket = (t: Row): DueKind | "none" => dueStatus(t.dueDate, t.status, today)?.kind ?? "none";
  const overdue = open.filter((t) => bucket(t) === "overdue").length;

  return (
    <>
      <PageHeader
        title="งานของฉัน"
        subtitle={open.length ? `ค้าง ${open.length} งาน${overdue ? ` · เลยกำหนด ${overdue}` : ""} · จากทุกกลุ่มที่คุณเป็นผู้รับผิดชอบ` : "การ์ดที่คุณเป็นผู้รับผิดชอบจากทุกกลุ่ม"}
      />

      {open.length === 0 ? (
        <div className="card flex flex-col items-center gap-2 px-6 py-14 text-center">
          <CheckCircle2 size={28} className="text-emerald-500" />
          <p className="font-medium">ไม่มีงานค้าง</p>
          <p className="text-sm text-neutral-500">เมื่อมีคนใส่ชื่อคุณเป็นผู้รับผิดชอบการ์ด งานจะขึ้นที่นี่</p>
        </div>
      ) : (
        <div className="space-y-5">
          {SECTIONS.map((sec) => {
            const rows = open.filter((t) => bucket(t) === sec.key);
            if (!rows.length) return null;
            return (
              <section key={sec.key} className="card p-2">
                <h2 className={`flex items-center gap-2 px-3 pb-1 pt-2 text-sm font-semibold ${sec.tone}`}>
                  {sec.label}
                  <span className="text-xs font-normal text-neutral-400">{rows.length}</span>
                </h2>
                <ul>
                  {rows.map((t) => (
                    <TaskRow key={t.id} t={t} today={today} />
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}

      {done.length > 0 && (
        <details className="group mt-6">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 px-1 text-sm font-medium text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200">
            <ChevronDown size={15} className="-rotate-90 transition group-open:rotate-0" />
            เสร็จล่าสุด
          </summary>
          <ul className="card mt-2 p-2">
            {done.map((t) => (
              <TaskRow key={t.id} t={t} today={today} />
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
