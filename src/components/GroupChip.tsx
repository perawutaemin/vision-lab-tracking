import Link from "next/link";
import { groupColor } from "@/lib/ui";

export function GroupChip({ group }: { group: { id: string; name: string; color: string } | null }) {
  if (!group) return <span className="text-sm text-neutral-400">ยังไม่มีกลุ่ม</span>;
  const c = groupColor(group.color);
  return (
    <Link href={`/groups/${group.id}`} className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${c.chip}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${c.dot}`} />
      {group.name}
    </Link>
  );
}
