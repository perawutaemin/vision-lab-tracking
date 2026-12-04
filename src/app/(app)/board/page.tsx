import { KanbanBoard } from "@/components/KanbanBoard";
import { PageHeader } from "@/components/PageHeader";
import { getBoardData } from "@/lib/queries";

export default async function BoardPage() {
  const data = await getBoardData();
  return (
    <>
      <PageHeader title="กระดานงาน" subtitle="งานของทุกกลุ่ม · ลากการ์ดเพื่อย้ายสถานะ คลิกเพื่อแก้ไข" />
      <KanbanBoard {...data} />
    </>
  );
}
