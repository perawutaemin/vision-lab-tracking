import { initials } from "@/lib/ui";

const PALETTE = ["bg-sky-600", "bg-emerald-600", "bg-violet-600", "bg-amber-600", "bg-rose-600", "bg-teal-600", "bg-indigo-600"];
const SIZES = { sm: "h-6 w-6 text-[10px]", md: "h-8 w-8 text-xs", lg: "h-14 w-14 text-lg", xl: "h-24 w-24 text-3xl" };

/** Profile photo if the user has one, otherwise colored initials. */
export function Avatar({ name, src, size = "md" }: { name: string; src?: string | null; size?: keyof typeof SIZES }) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={name} title={name} draggable={false} className={`shrink-0 rounded-full bg-neutral-200 object-cover dark:bg-neutral-700 ${SIZES[size]}`} />;
  }
  const hash = [...name].reduce((a, c) => a + c.charCodeAt(0), 0);
  return (
    <span
      title={name}
      className={`inline-flex shrink-0 select-none items-center justify-center rounded-full font-medium text-white ${PALETTE[hash % PALETTE.length]} ${SIZES[size]}`}
    >
      {initials(name)}
    </span>
  );
}
