"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, ArrowRightLeft, Check, Users } from "lucide-react";
import { setUserGroup } from "@/app/actions";
import { avatarUrl, groupColor } from "@/lib/ui";
import { Avatar } from "./Avatar";
import { Modal } from "./Modal";
import { Select } from "./Select";

type Group = { id: string; name: string; color: string; memberCount?: number };
type Person = { id: string; name: string; avatarKey: string | null };

function GroupBadge({ group }: { group: Group | null }) {
  if (!group)
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-neutral-100 px-2.5 py-1 text-xs font-medium text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">
        <span className="h-2 w-2 rounded-full bg-neutral-300" />
        ไม่มีกลุ่ม
      </span>
    );
  const c = groupColor(group.color);
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${c.chip}`}>
      <span className={`h-2 w-2 rounded-full ${c.dot}`} />
      {group.name}
    </span>
  );
}

/** Summary shown before any move: who, from where, to where. */
function MoveSummary({ person, from, to }: { person: Person; from: Group | null; to: Group | null }) {
  return (
    <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-4 dark:border-neutral-700 dark:bg-neutral-800/50">
      <div className="flex items-center gap-2.5">
        <Avatar name={person.name} src={avatarUrl(person.avatarKey)} />
        <span className="truncate text-sm font-medium">{person.name}</span>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <GroupBadge group={from} />
        <ArrowRight size={16} className="text-neutral-400" />
        <GroupBadge group={to} />
      </div>
      <p className="mt-3 text-xs text-neutral-500">การ์ดที่สร้างไว้จะยังอยู่ในกลุ่มเดิม ไม่ได้ย้ายตามไปด้วย</p>
    </div>
  );
}

/** "ย้ายกลุ่ม" button on a user's page: pick the destination, review, confirm. */
export function MoveGroupButton({ person, current, groups }: { person: Person; current: Group | null; groups: Group[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<string | null>(null); // group id, "" = no group, null = not chosen
  const [pending, startTransition] = useTransition();

  const choices: (Group | null)[] = [...groups.filter((g) => g.id !== current?.id), ...(current ? [null] : [])];
  const targetGroup = target === null ? undefined : target === "" ? null : (groups.find((g) => g.id === target) ?? null);

  function close() {
    setOpen(false);
    setTarget(null);
  }

  return (
    <>
      <button onClick={() => setOpen(true)} className="btn-ghost">
        <ArrowRightLeft size={16} />
        ย้ายกลุ่ม
      </button>
      <Modal open={open} onClose={close} locked={pending} title="ย้ายกลุ่ม" description={`เลือกกลุ่มใหม่ให้ ${person.name}`} icon={<ArrowRightLeft size={20} />}>
        <p className="mb-2 text-sm">
          <span className="text-neutral-500">กลุ่มปัจจุบัน: </span>
          <GroupBadge group={current} />
        </p>

        <p className="mb-2 mt-4 text-sm font-medium">ย้ายไปที่</p>
        <div role="radiogroup" aria-label="กลุ่มปลายทาง" className="space-y-1.5">
          {choices.map((g) => {
            const value = g?.id ?? "";
            const selected = target === value;
            return (
              <button
                key={value || "none"}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setTarget(value)}
                className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm transition ${
                  selected
                    ? "border-brand-blue bg-brand-blue/5 ring-1 ring-brand-blue"
                    : "border-neutral-200 hover:border-neutral-300 hover:bg-neutral-50 dark:border-neutral-700 dark:hover:bg-neutral-800/60"
                }`}
              >
                <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${g ? groupColor(g.color).dot : "bg-neutral-300"}`} />
                <span className="flex-1 truncate">{g ? g.name : "ไม่มีกลุ่ม (นำออกจากกลุ่ม)"}</span>
                {g?.memberCount !== undefined && (
                  <span className="flex items-center gap-1 text-xs text-neutral-400">
                    <Users size={12} />
                    {g.memberCount}
                  </span>
                )}
                <span className={`flex h-5 w-5 items-center justify-center rounded-full ${selected ? "bg-brand-blue text-white" : "border border-neutral-300 dark:border-neutral-600"}`}>
                  {selected && <Check size={13} strokeWidth={3} />}
                </span>
              </button>
            );
          })}
          {choices.length === 0 && <p className="text-sm text-neutral-400">ยังไม่มีกลุ่มอื่นให้ย้ายไป</p>}
        </div>

        {targetGroup !== undefined && (
          <div className="mt-4">
            <MoveSummary person={person} from={current} to={targetGroup} />
          </div>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={close} disabled={pending} className="btn-ghost">ยกเลิก</button>
          <button
            type="button"
            disabled={pending || target === null}
            onClick={() =>
              startTransition(async () => {
                await setUserGroup(person.id, target || null);
                close();
                router.refresh();
              })
            }
            className="btn"
          >
            {pending ? "กำลังย้าย…" : "ยืนยันย้ายกลุ่ม"}
          </button>
        </div>
      </Modal>
    </>
  );
}

/**
 * "เพิ่มสมาชิก" on a group's members tab. Adding someone who already belongs to another group
 * moves them, so that case asks for confirmation first.
 */
export function AddMemberControl({
  group,
  candidates,
}: {
  group: Group;
  candidates: (Person & { group: Group | null })[];
}) {
  const router = useRouter();
  const [selected, setSelected] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();
  const person = candidates.find((c) => c.id === selected);

  function add() {
    if (!person) return;
    startTransition(async () => {
      await setUserGroup(person.id, group.id);
      setConfirming(false);
      setSelected("");
      router.refresh();
    });
  }

  return (
    <div className="flex gap-2">
      <SelectPerson candidates={candidates} value={selected} onChange={setSelected} />
      <button type="button" disabled={!person || pending} onClick={() => (person?.group ? setConfirming(true) : add())} className="btn">
        เพิ่ม
      </button>
      {person && (
        <Modal
          open={confirming}
          onClose={() => setConfirming(false)}
          locked={pending}
          title="ย้ายมากลุ่มนี้?"
          description={`${person.name} อยู่ในกลุ่มอื่นอยู่แล้ว ถ้าเพิ่มเข้ากลุ่มนี้จะถูกย้ายออกจากกลุ่มเดิม`}
          icon={<ArrowRightLeft size={20} />}
        >
          <MoveSummary person={person} from={person.group} to={group} />
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" onClick={() => setConfirming(false)} disabled={pending} className="btn-ghost">ยกเลิก</button>
            <button type="button" onClick={add} disabled={pending} className="btn">
              {pending ? "กำลังย้าย…" : "ยืนยันย้ายกลุ่ม"}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}


function SelectPerson({ candidates, value, onChange }: { candidates: (Person & { group: Group | null })[]; value: string; onChange: (v: string) => void }) {
  return (
    <Select
      value={value}
      onChange={onChange}
      placeholder="เลือกคนที่จะเพิ่ม…"
      className="w-64"
      options={candidates.map((u) => ({ value: u.id, label: u.name, avatar: u.name, hint: u.group ? u.group.name : "ไม่มีกลุ่ม" }))}
    />
  );
}
