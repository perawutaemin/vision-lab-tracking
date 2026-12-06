import Link from "next/link";
import { Megaphone, Pin, CalendarDays } from "lucide-react";
import { AnnouncementMenu, MarkAnnouncementsRead, NewAnnouncementButton } from "@/components/Announcements";
import { Avatar } from "@/components/Avatar";
import { PageHeader } from "@/components/PageHeader";
import { canModerate, postableGroups, unreadAnnouncements, visibleAnnouncementsWhere } from "@/lib/announcements";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isMainAdmin, visibleGroupsWhere } from "@/lib/permissions";
import { avatarUrl, groupColor, relativeTime } from "@/lib/ui";

/** e.g. "6 ธ.ค. 2569 · 14:30 น." in Thai time (the server may run in another time zone). */
const postedAt = (d: Date) =>
  `${d.toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok" })} · ${d.toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" })} น.`;

/** Turn URLs in plain text into links. */
function Linkified({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s]+)/g);
  return (
    <>
      {parts.map((p, i) =>
        /^https?:\/\//.test(p) ? (
          <a key={i} href={p} target="_blank" rel="noreferrer" className="break-all text-brand-blue underline-offset-2 hover:underline">
            {p}
          </a>
        ) : (
          p
        ),
      )}
    </>
  );
}

export default async function AnnouncementsPage({ searchParams }: { searchParams: Promise<{ scope?: string }> }) {
  const me = await requireUser();
  const { scope = "all" } = await searchParams;
  const admin = isMainAdmin(me);

  const [visible, groups, postable, unread] = await Promise.all([
    visibleAnnouncementsWhere(me),
    prisma.group.findMany({ where: await visibleGroupsWhere(me), orderBy: { name: "asc" }, select: { id: true, name: true, color: true } }),
    postableGroups(me),
    unreadAnnouncements(me),
  ]);

  const filter = scope === "lab" ? { groupId: null } : scope !== "all" ? { groupId: scope } : {};
  const items = await prisma.announcement.findMany({
    where: { AND: [visible, filter] },
    orderBy: [{ pinned: "desc" }, { createdAt: "desc" }],
    include: {
      author: { select: { id: true, name: true, avatarKey: true } },
      group: { select: { id: true, name: true, color: true } },
    },
    take: 100,
  });
  const readAt = me.announcementsReadAt ?? new Date(0);
  const moderatable = new Set(
    (await Promise.all(items.map(async (a) => ((await canModerate(me, a)) ? a.id : null)))).filter(Boolean) as string[],
  );
  const canPost = admin || postable.length > 0;

  const pill = (active: boolean) =>
    `inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm transition ${
      active ? "bg-brand-navy text-white dark:bg-white dark:text-neutral-900" : "bg-neutral-100 text-neutral-600 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700"
    }`;

  return (
    <>
      <MarkAnnouncementsRead unread={unread} />
      <PageHeader
        title="ประกาศ"
        subtitle={unread > 0 ? `${unread} ประกาศใหม่` : "ข่าวสารจากแล็บและกลุ่มของคุณ"}
        action={canPost ? <NewAnnouncementButton canLab={admin} groups={postable} /> : undefined}
      />

      <nav aria-label="กรองประกาศ" className="-mx-4 mb-5 flex gap-2 overflow-x-auto px-4 md:mx-0 md:px-0">
        <Link href="/announcements" className={pill(scope === "all")}>ทั้งหมด</Link>
        <Link href="/announcements?scope=lab" className={pill(scope === "lab")}>ทั้งแล็บ</Link>
        {groups.map((g) => (
          <Link key={g.id} href={`/announcements?scope=${g.id}`} className={pill(scope === g.id)}>
            <span className={`h-2 w-2 rounded-full ${groupColor(g.color).dot}`} />
            {g.name}
          </Link>
        ))}
      </nav>

      {items.length === 0 ? (
        <div className="card flex flex-col items-center px-6 py-16 text-center">
          <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-neutral-100 text-neutral-400 dark:bg-neutral-800">
            <Megaphone size={22} />
          </span>
          <p className="font-medium">ยังไม่มีประกาศ</p>
          {canPost && <p className="mt-1 text-sm text-neutral-500">กด "ประกาศใหม่" เพื่อแจ้งข่าวถึงทุกคน</p>}
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((a) => {
            const isNew = a.createdAt > readAt && a.authorId !== me.id;
            const c = a.group ? groupColor(a.group.color) : null;
            return (
              <li
                key={a.id}
                id={a.id}
                className={`card scroll-mt-24 p-5 ${a.pinned ? "border-amber-200 bg-amber-50/40 dark:border-amber-500/30 dark:bg-amber-500/5" : ""} ${isNew ? "ring-2 ring-brand-blue/30" : ""}`}
              >
                <div className="flex items-start gap-3">
                  <Avatar name={a.author?.name ?? "?"} src={avatarUrl(a.author?.avatarKey)} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-neutral-500">
                      <span className="font-medium text-neutral-800 dark:text-neutral-200">{a.author?.name ?? "ผู้ใช้ที่ถูกลบ"}</span>
                      <time dateTime={a.createdAt.toISOString()} title={relativeTime(a.createdAt)} className="inline-flex items-center gap-1">
                        <CalendarDays size={12} className="text-neutral-400" />
                        {postedAt(a.createdAt)}
                      </time>
                      {a.updatedAt.getTime() - a.createdAt.getTime() > 2000 && <span>· แก้ไขแล้ว</span>}
                      {a.group && c ? (
                        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium ${c.chip}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${c.dot}`} />
                          {a.group.name}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-brand-navy/10 px-2 py-0.5 font-medium text-brand-navy dark:bg-white/10 dark:text-white">
                          <Megaphone size={11} /> ทั้งแล็บ
                        </span>
                      )}
                      {a.pinned && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 font-medium text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                          <Pin size={11} /> ปักหมุด
                        </span>
                      )}
                      {isNew && <span className="rounded-full bg-brand-blue px-2 py-0.5 font-semibold text-white">ใหม่</span>}
                    </div>
                    <h2 className="mt-1.5 text-base font-semibold leading-snug">{a.title}</h2>
                    {a.content && (
                      <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
                        <Linkified text={a.content} />
                      </p>
                    )}
                  </div>
                  {moderatable.has(a.id) && (
                    <AnnouncementMenu
                      announcement={{ id: a.id, title: a.title, content: a.content, groupId: a.groupId, pinned: a.pinned }}
                      canLab={admin}
                      groups={postable}
                    />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
