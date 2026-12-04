import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteGroup, setUserGroup } from "@/app/actions";
import { Avatar } from "@/components/Avatar";
import { KanbanBoard } from "@/components/KanbanBoard";
import { Select } from "@/components/Select";
import { prisma } from "@/lib/db";
import { getBoardData } from "@/lib/queries";
import { groupColor } from "@/lib/ui";

export default async function GroupPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const group = await prisma.group.findUnique({
    where: { id },
    include: { members: { orderBy: { name: "asc" }, include: { _count: { select: { tasks: true } } } } },
  });
  if (!group) notFound();

  const [board, available] = await Promise.all([
    getBoardData({ groupId: id }),
    prisma.user.findMany({ where: { role: "MEMBER", NOT: { groupId: id } }, orderBy: { name: "asc" }, include: { group: true } }),
  ]);

  async function addMember(formData: FormData) {
    "use server";
    const userId = String(formData.get("userId") ?? "");
    if (userId) await setUserGroup(userId, id);
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/groups" className="text-sm text-neutral-500 hover:underline">← กลุ่มทั้งหมด</Link>
          <div className="mt-2 flex items-center gap-2">
            <span className={`h-3 w-3 rounded-full ${groupColor(group.color).dot}`} />
            <h1 className="text-2xl font-semibold tracking-tight">{group.name}</h1>
          </div>
          {group.description && <p className="mt-1 text-sm text-neutral-500">{group.description}</p>}
        </div>
        <form action={deleteGroup.bind(null, id)}>
          <button className="rounded-full px-3 py-2 text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10">ลบกลุ่ม</button>
        </form>
      </div>

      <section className="card mb-8 p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-medium">สมาชิก ({group.members.length})</h2>
          {available.length > 0 && (
            <form action={addMember} className="flex gap-2">
              <Select
                name="userId"
                required
                placeholder="เลือกคนที่จะเพิ่ม…"
                className="w-64"
                options={available.map((u) => ({ value: u.id, label: u.name, avatar: u.name, hint: u.group ? u.group.name : "ไม่มีกลุ่ม" }))}
              />
              <button className="btn">เพิ่ม</button>
            </form>
          )}
        </div>
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {group.members.map((m) => (
            <li key={m.id} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-neutral-50 dark:hover:bg-neutral-800/50">
              <Link href={`/users/${m.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                <Avatar name={m.name} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{m.name}</p>
                  <p className="text-xs text-neutral-500">{m._count.tasks} งาน</p>
                </div>
              </Link>
              <form action={setUserGroup.bind(null, m.id, null)}>
                <button title="นำออกจากกลุ่ม" className="rounded-lg px-2 py-1 text-xs text-neutral-400 hover:bg-neutral-200 hover:text-neutral-700 dark:hover:bg-neutral-700">✕</button>
              </form>
            </li>
          ))}
          {group.members.length === 0 && <li className="text-sm text-neutral-400">ยังไม่มีสมาชิก</li>}
        </ul>
      </section>

      <h2 className="mb-3 text-lg font-semibold">กระดานงานของกลุ่ม</h2>
      <KanbanBoard {...board} groupId={id} />
    </>
  );
}
