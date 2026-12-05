"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, UserMinus } from "lucide-react";
import { addToGroup, removeFromGroup } from "@/app/actions";
import { avatarUrl, groupColor } from "@/lib/ui";
import { Avatar } from "./Avatar";
import { Modal } from "./Modal";
import { Select } from "./Select";

type Group = { id: string; name: string; color: string };

/** Group page: add a person to this group. They keep any other groups, so no confirmation is needed. */
export function AddMemberControl({
  groupId,
  candidates,
}: {
  groupId: string;
  candidates: { id: string; name: string; avatarKey: string | null; groupNames: string[] }[];
}) {
  const router = useRouter();
  const [selected, setSelected] = useState("");
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex gap-2">
      <Select
        value={selected}
        onChange={setSelected}
        placeholder="เลือกคนที่จะเพิ่ม…"
        className="w-64"
        options={candidates.map((u) => ({
          value: u.id,
          label: u.name,
          avatar: u.name,
          hint: u.groupNames.length ? `อยู่ ${u.groupNames.length} กลุ่ม` : "ยังไม่มีกลุ่ม",
        }))}
      />
      <button
        type="button"
        disabled={!selected || pending}
        onClick={() =>
          startTransition(async () => {
            await addToGroup(selected, groupId);
            setSelected("");
            router.refresh();
          })
        }
        className="btn"
      >
        {pending ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
        เพิ่ม
      </button>
    </div>
  );
}

/** "นำออก" with a confirmation that only this group is affected. */
export function RemoveFromGroupButton({
  person,
  group,
  isAdmin,
  otherGroups,
  label = "นำออก",
}: {
  person: { id: string; name: string; avatarKey: string | null };
  group: Group;
  isAdmin: boolean;
  otherGroups: number;
  label?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const c = groupColor(group.color);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs text-neutral-500 transition hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10"
      >
        <UserMinus size={14} />
        {label}
      </button>
      <Modal
        danger
        open={open}
        onClose={() => setOpen(false)}
        locked={pending}
        title="นำออกจากกลุ่ม?"
        description={`${person.name} จะไม่อยู่ในกลุ่ม ${group.name} อีก`}
        icon={<UserMinus size={20} />}
      >
        <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-4 text-sm dark:border-neutral-700 dark:bg-neutral-800/50">
          <div className="flex items-center gap-2.5">
            <Avatar name={person.name} src={avatarUrl(person.avatarKey)} />
            <span className="min-w-0 flex-1 truncate font-medium">{person.name}</span>
            <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${c.chip}`}>
              <span className={`h-2 w-2 rounded-full ${c.dot}`} />
              {group.name}
            </span>
          </div>
          <ul className="mt-3 space-y-1 text-xs text-neutral-500">
            {isAdmin && <li>• บทบาทหัวหน้า/รองหัวหน้าในกลุ่มนี้จะหายไปด้วย</li>}
            <li>• {otherGroups > 0 ? `ยังอยู่ในอีก ${otherGroups} กลุ่มตามเดิม` : "จะไม่มีกลุ่มเหลืออยู่"}</li>
            <li>• การ์ดที่สร้างไว้ยังอยู่ในกลุ่มนี้</li>
          </ul>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={() => setOpen(false)} disabled={pending} className="btn-ghost">ยกเลิก</button>
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                await removeFromGroup(person.id, group.id);
                setOpen(false);
                router.refresh();
              })
            }
            className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-red-700 disabled:opacity-60"
          >
            {pending ? "กำลังนำออก…" : "นำออกจากกลุ่ม"}
          </button>
        </div>
      </Modal>
    </>
  );
}

/** User page: add this person to another group. */
export function JoinGroupControl({ userId, groups }: { userId: string; groups: (Group & { memberCount: number })[] }) {
  const router = useRouter();
  const [selected, setSelected] = useState("");
  const [pending, startTransition] = useTransition();
  if (groups.length === 0) return null;
  return (
    <div className="flex gap-2">
      <Select
        value={selected}
        onChange={setSelected}
        placeholder="เพิ่มเข้ากลุ่ม…"
        className="w-56"
        options={groups.map((g) => ({ value: g.id, label: g.name, dot: groupColor(g.color).dot, hint: `${g.memberCount} คน` }))}
      />
      <button
        type="button"
        disabled={!selected || pending}
        onClick={() =>
          startTransition(async () => {
            await addToGroup(userId, selected);
            setSelected("");
            router.refresh();
          })
        }
        className="btn"
      >
        {pending ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
        เพิ่ม
      </button>
    </div>
  );
}
