"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, UsersRound } from "lucide-react";
import { createGroup } from "@/app/actions";
import { GROUP_COLORS } from "@/lib/ui";
import { MemberPicker, type Candidate } from "./MemberPicker";
import { Select } from "./Select";
import { Field, Modal } from "./Modal";

/**
 * `pickLead` (ผู้ดูแลหลัก): choose the หัวหน้าโปรเจ็ค from `candidates` (which then include yourself).
 * Otherwise the creator is the หัวหน้า and `candidates` are everyone else.
 */
export function CreateGroupDialog({
  open,
  onClose,
  candidates = [],
  pickLead = false,
  meId,
}: {
  open: boolean;
  onClose: () => void;
  candidates?: Candidate[];
  pickLead?: boolean;
  meId?: string;
}) {
  const router = useRouter();
  const [color, setColor] = useState("blue");
  const [error, setError] = useState<string | null>(null);
  const [lead, setLead] = useState("");
  const [deputies, setDeputies] = useState<string[]>([]);
  const [members, setMembers] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();

  function close() {
    setError(null);
    setColor("blue");
    setLead("");
    setDeputies([]);
    setMembers([]);
    onClose();
  }

  // One role per person: whoever is picked above drops out of the lists below.
  const deputyChoices = candidates.filter((c) => c.id !== lead);
  const memberChoices = deputyChoices.filter((c) => !deputies.includes(c.id));
  const chooseLead = (id: string) => {
    setLead(id);
    setDeputies((d) => d.filter((x) => x !== id));
    setMembers((m) => m.filter((x) => x !== id));
  };
  const chooseDeputies = (ids: string[]) => {
    setDeputies(ids);
    setMembers((m) => m.filter((x) => !ids.includes(x)));
  };
  const total = (lead ? 1 : 0) + deputies.length + members.length;

  return (
    <Modal wide open={open} onClose={close} locked={pending} title="สร้างกลุ่มใหม่" description="แต่ละกลุ่มจะมีกระดานงานและรายชื่อสมาชิกของตัวเอง" icon={<UsersRound size={20} />}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const formData = new FormData(e.currentTarget);
          startTransition(async () => {
            formData.set("color", color);
            if (lead) formData.set("leadId", lead);
            deputies.forEach((id) => formData.append("deputyIds", id));
            members.forEach((id) => formData.append("memberIds", id));
            const res = await createGroup(formData);
            if (!res.ok) return setError(res.error);
            close();
            router.push(`/groups/${res.id}`);
          });
        }}
      >
        <Field label="ชื่อกลุ่ม" required>
          <input name="name" required maxLength={80} placeholder="เช่น Object Detection" className="input h-10" />
        </Field>
        <Field label="คำอธิบาย" hint="ไม่บังคับ">
          <textarea name="description" rows={2} maxLength={300} placeholder="กลุ่มนี้ทำอะไร" className="input resize-none" />
        </Field>
        <Field label="สีของกลุ่ม">
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="สีของกลุ่ม">
            {Object.entries(GROUP_COLORS).map(([key, c]) => (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={color === key}
                aria-label={c.label}
                title={c.label}
                onClick={() => setColor(key)}
                className={`flex h-9 w-9 items-center justify-center rounded-full text-white transition ${c.dot} ${
                  color === key ? "ring-2 ring-neutral-900 ring-offset-2 dark:ring-white dark:ring-offset-neutral-900" : "hover:scale-110"
                }`}
              >
                {color === key && <Check size={16} strokeWidth={3} />}
              </button>
            ))}
          </div>
        </Field>

        {pickLead && (
          <Field label="หัวหน้าโปรเจ็ค" hint="ไม่บังคับ · ตั้งทีหลังได้">
            <Select
              value={lead}
              onChange={chooseLead}
              searchable
              aria-label="หัวหน้าโปรเจ็ค"
              options={[
                { value: "", label: "ยังไม่กำหนด" },
                ...candidates.map((c) => ({ value: c.id, label: c.id === meId ? `${c.name} (คุณ)` : c.name, hint: c.isMain ? "ผู้ดูแลหลัก" : undefined })),
              ]}
            />
          </Field>
        )}

        {deputyChoices.length > 0 && (
          <div>
            <span className="mb-1.5 flex items-baseline justify-between text-sm font-medium">
              รองหัวหน้า
              <span className="text-xs font-normal text-neutral-400">{deputies.length > 0 ? `เลือกแล้ว ${deputies.length} คน` : "ไม่บังคับ"}</span>
            </span>
            <MemberPicker candidates={deputyChoices} selected={deputies} onChange={chooseDeputies} />
          </div>
        )}

        {memberChoices.length > 0 && (
          <div>
            <span className="mb-1.5 flex items-baseline justify-between text-sm font-medium">
              สมาชิก
              <span className="text-xs font-normal text-neutral-400">{members.length > 0 ? `เลือกแล้ว ${members.length} คน` : "ไม่บังคับ · เพิ่มทีหลังได้"}</span>
            </span>
            <MemberPicker candidates={memberChoices} selected={members} onChange={setMembers} />
          </div>
        )}

        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>}

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={close} disabled={pending} className="btn-ghost">ยกเลิก</button>
          <button disabled={pending} className="btn">
            {pending ? "กำลังสร้าง…" : total > 0 ? `สร้างกลุ่ม · ${total} คน` : "สร้างกลุ่ม"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/** Button + dialog, for server-rendered pages. */
export function CreateGroupButton({ candidates, pickLead, meId }: { candidates: Candidate[]; pickLead?: boolean; meId?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} className="btn">
        <span className="text-base leading-none">＋</span> สร้างกลุ่มใหม่
      </button>
      <CreateGroupDialog open={open} onClose={() => setOpen(false)} candidates={candidates} pickLead={pickLead} meId={meId} />
    </>
  );
}
