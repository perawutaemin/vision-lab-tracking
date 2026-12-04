import Link from "next/link";
import { notFound } from "next/navigation";
import { setUserGroup } from "@/app/actions";
import { Avatar } from "@/components/Avatar";
import { BackLink } from "@/components/BackLink";
import { GroupChip } from "@/components/GroupChip";
import { Select } from "@/components/Select";
import { prisma } from "@/lib/db";
import { STATUSES, avatarUrl, groupColor } from "@/lib/ui";

export default async function UserPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [user, groups] = await Promise.all([
    prisma.user.findUnique({
      where: { id },
      include: {
        group: { include: { members: { select: { id: true, name: true, avatarKey: true }, orderBy: { name: "asc" } } } },
        tasks: { orderBy: { updatedAt: "desc" }, include: { group: true } },
      },
    }),
    prisma.group.findMany({ orderBy: { name: "asc" } }),
  ]);
  if (!user) notFound();

  async function changeGroup(formData: FormData) {
    "use server";
    await setUserGroup(id, String(formData.get("groupId") ?? "") || null);
  }

  const teammates = user.group?.members.filter((m) => m.id !== user.id) ?? [];

  return (
    <>
      <BackLink href="/users" label="ผู้ใช้ทั้งหมด" />

      <section className="card mt-4 flex flex-wrap items-center gap-4 p-6">
        <Avatar name={user.name} src={avatarUrl(user.avatarKey)} size="lg" />
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold">{user.name}</h1>
          <p className="text-sm text-neutral-500">{user.email}{user.studentId && ` · รหัส ${user.studentId}`}</p>
          <div className="mt-2"><GroupChip group={user.group} /></div>
        </div>
        <form action={changeGroup} className="flex gap-2">
          <Select
            name="groupId"
            defaultValue={user.groupId ?? ""}
            aria-label="กลุ่ม"
            className="w-52"
            options={[{ value: "", label: "ไม่มีกลุ่ม" }, ...groups.map((g) => ({ value: g.id, label: g.name, dot: groupColor(g.color).dot }))]}
          />
          <button className="btn-ghost">ย้ายกลุ่ม</button>
        </form>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_18rem]">
        <section>
          <h2 className="mb-3 font-medium">งานที่รับผิดชอบ ({user.tasks.length})</h2>
          <div className="space-y-4">
            {STATUSES.map((s) => {
              const items = user.tasks.filter((t) => t.status === s.key);
              if (!items.length) return null;
              return (
                <div key={s.key}>
                  <p className="mb-2 flex items-center gap-2 text-xs font-medium text-neutral-500">
                    <span className={`h-2 w-2 rounded-full ${s.dot}`} />{s.label} · {items.length}
                  </p>
                  <ul className="card divide-y divide-neutral-100 dark:divide-neutral-800">
                    {items.map((t) => (
                      <li key={t.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                        <span>{t.title}</span>
                        {t.group && <span className="shrink-0 text-xs text-neutral-500">{t.group.name}</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
            {user.tasks.length === 0 && <p className="text-sm text-neutral-400">ยังไม่มีงาน</p>}
          </div>
        </section>

        <aside>
          <h2 className="mb-3 font-medium">เพื่อนร่วมกลุ่ม</h2>
          <ul className="card space-y-1 p-2">
            {teammates.map((m) => (
              <li key={m.id}>
                <Link href={`/users/${m.id}`} className="flex items-center gap-2 rounded-lg px-2 py-2 text-sm hover:bg-neutral-50 dark:hover:bg-neutral-800/50">
                  <Avatar name={m.name} src={avatarUrl(m.avatarKey)} size="sm" />{m.name}
                </Link>
              </li>
            ))}
            {teammates.length === 0 && <li className="px-2 py-2 text-sm text-neutral-400">—</li>}
          </ul>
        </aside>
      </div>
    </>
  );
}
