"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Crown, GraduationCap, ShieldCheck, ShieldOff } from "lucide-react";
import { setGroupAdmin } from "@/app/actions";
import { avatarUrl } from "@/lib/ui";
import { Avatar } from "./Avatar";
import { Modal } from "./Modal";

export function RoleBadge({ role }: { role: "main" | "sub" | "student" }) {
  if (role === "student")
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] font-medium text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">
        <GraduationCap size={12} />
        นิสิต
      </span>
    );
  return role === "main" ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
      <Crown size={12} />
      ผู้ดูแลหลัก
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-brand-blue/10 px-2 py-0.5 text-[11px] font-medium text-brand-blue dark:text-blue-300">
      <ShieldCheck size={12} />
      ผู้ดูแลย่อย
    </span>
  );
}

/** Professor-only control on a member row: make / unmake ผู้ดูแลย่อย, with confirmation. */
export function GroupAdminToggle({
  member,
  groupId,
  groupName,
}: {
  member: { id: string; name: string; avatarKey: string | null; isGroupAdmin: boolean };
  groupId: string;
  groupName: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const promote = !member.isGroupAdmin;

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs transition ${
          promote
            ? "text-brand-blue hover:bg-brand-blue/10"
            : "text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
        }`}
      >
        {promote ? <ShieldCheck size={14} /> : <ShieldOff size={14} />}
        {promote ? "ตั้งเป็นผู้ดูแลย่อย" : "ยกเลิกผู้ดูแลย่อย"}
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        locked={pending}
        title={promote ? "ตั้งเป็นผู้ดูแลย่อย?" : "ยกเลิกผู้ดูแลย่อย?"}
        description={
          promote
            ? `${member.name} จะช่วยดูแลกลุ่ม ${groupName} รองจากผู้ดูแลหลัก`
            : `${member.name} จะกลับเป็นนิสิตทั่วไปของกลุ่ม ${groupName}`
        }
        icon={promote ? <ShieldCheck size={20} /> : <ShieldOff size={20} />}
      >
        <div className="flex items-center gap-3 rounded-2xl border border-neutral-200 bg-neutral-50 p-4 dark:border-neutral-700 dark:bg-neutral-800/50">
          <Avatar name={member.name} src={avatarUrl(member.avatarKey)} />
          <span className="min-w-0 flex-1 truncate text-sm font-medium">{member.name}</span>
          <RoleBadge role={promote ? "sub" : "student"} />
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={() => setOpen(false)} disabled={pending} className="btn-ghost">ยกเลิก</button>
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                await setGroupAdmin(member.id, groupId, promote);
                setOpen(false);
                router.refresh();
              })
            }
            className="btn"
          >
            {pending ? "กำลังบันทึก…" : promote ? "ยืนยันตั้งผู้ดูแลย่อย" : "ยืนยันยกเลิก"}
          </button>
        </div>
      </Modal>
    </>
  );
}
