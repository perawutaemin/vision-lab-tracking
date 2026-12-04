export const SIDEBAR_COOKIE = "vl_sidebar";

export const STATUSES = [
  { key: "TODO", label: "To Do", dot: "bg-neutral-400" },
  { key: "DOING", label: "Doing", dot: "bg-blue-500" },
  { key: "REVIEW", label: "Review", dot: "bg-amber-500" },
  { key: "DONE", label: "Done", dot: "bg-emerald-500" },
] as const;

export type StatusKey = (typeof STATUSES)[number]["key"];

export function isStatus(value: string): value is StatusKey {
  return STATUSES.some((s) => s.key === value);
}

// Full class strings so Tailwind keeps them.
export const GROUP_COLORS: Record<string, { dot: string; chip: string; label: string }> = {
  blue: { dot: "bg-blue-500", chip: "bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300", label: "ฟ้า" },
  emerald: { dot: "bg-emerald-500", chip: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300", label: "เขียว" },
  violet: { dot: "bg-violet-500", chip: "bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300", label: "ม่วง" },
  amber: { dot: "bg-amber-500", chip: "bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300", label: "เหลือง" },
  rose: { dot: "bg-rose-500", chip: "bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300", label: "ชมพู" },
  cyan: { dot: "bg-cyan-500", chip: "bg-cyan-50 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300", label: "ฟ้าอมเขียว" },
};

export function groupColor(color?: string | null) {
  return GROUP_COLORS[color ?? ""] ?? GROUP_COLORS.blue;
}

// Academic titles / honorifics to skip so "ผศ.ดร.พลวัต ช่อผูก" becomes "พช", not "ผช".
const TITLE_PREFIX = /^(?:ศ\.|รศ\.|ผศ\.|ดร\.|อ\.|นพ\.|พญ\.|อาจารย์(?=\s)|นางสาว|นาย|นาง|Prof\.|Assoc\.|Asst\.|Dr\.|Mr\.|Mrs\.|Ms\.)\s*/i;

export function initials(name: string) {
  let rest = name.trim();
  for (let prev = ""; prev !== rest; ) {
    prev = rest;
    rest = rest.replace(TITLE_PREFIX, "");
  }
  const parts = (rest || name.trim()).split(/\s+/);
  return (parts[0]?.[0] ?? "?") + (parts[1]?.[0] ?? "");
}

/** URL for a stored profile photo; the key changes on every upload, so it doubles as a cache-buster. */
export function avatarUrl(key?: string | null) {
  return key ? `/api/avatars/${key}` : null;
}

export function relativeTime(date: Date | string, now: Date = new Date()) {
  const d = typeof date === "string" ? new Date(date) : date;
  const min = Math.round((now.getTime() - d.getTime()) / 60000);
  if (min < 1) return "เมื่อสักครู่";
  if (min < 60) return `${min} นาทีที่แล้ว`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr} ชั่วโมงที่แล้ว`;
  const days = Math.round(hr / 24);
  if (days < 30) return `${days} วันที่แล้ว`;
  return d.toLocaleDateString("th-TH", { day: "numeric", month: "short" });
}

export type UserRoleKey = "student" | "lead" | "main";

/** System-level roles (users page). */
export const USER_ROLES: { key: UserRoleKey; label: string; description: string }[] = [
  { key: "student", label: "นิสิต", description: "เห็นและทำงานในกลุ่มที่ตัวเองอยู่" },
  { key: "lead", label: "ผู้ดูแลย่อย", description: "สร้างกลุ่มเองได้ และเป็นหัวหน้าโปรเจ็คของกลุ่มที่สร้าง" },
  { key: "main", label: "ผู้ดูแลหลัก", description: "อยู่ทุกกลุ่มอัตโนมัติ จัดการได้ทุกอย่าง" },
];

/** ADMIN = ผู้ดูแลหลัก, LEAD = ผู้ดูแลย่อย (can create groups), otherwise นิสิต. */
export function userRole(u: { role: string }): UserRoleKey {
  if (u.role === "ADMIN") return "main";
  if (u.role === "LEAD") return "lead";
  return "student";
}

/** Roles inside one group. */
export type GroupRoleKey = "LEAD" | "DEPUTY" | "MEMBER";
export const GROUP_ROLE_LABEL: Record<GroupRoleKey | "ADMIN", string> = {
  ADMIN: "ผู้ดูแลหลัก",
  LEAD: "หัวหน้าโปรเจ็ค",
  DEPUTY: "รองหัวหน้า",
  MEMBER: "สมาชิก",
};

export const roleLabel = (key: UserRoleKey) => USER_ROLES.find((r) => r.key === key)!.label;

/** Badge variants for roles (system and per-group). Kept here so server pages can use groupBadge(). */
export type BadgeRole = "main" | "sub" | "lead" | "deputy" | "member" | "student";
export const groupBadge = (r: string): BadgeRole => (r === "LEAD" ? "lead" : r === "DEPUTY" ? "deputy" : "member");
/** Badge for a system role (users page): the system-level "lead" is shown as ผู้ดูแลย่อย. */
export const systemBadge = (r: UserRoleKey): BadgeRole => (r === "lead" ? "sub" : r);
