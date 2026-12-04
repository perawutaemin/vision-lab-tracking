import { redirect } from "next/navigation";

// The board now lives inside each research group (/groups/[id]); keep old links working.
export default async function BoardRedirect({ searchParams }: { searchParams: Promise<{ group?: string }> }) {
  const { group } = await searchParams;
  redirect(group && group !== "none" ? `/groups/${group}` : "/groups");
}
