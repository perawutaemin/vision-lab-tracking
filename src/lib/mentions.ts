/**
 * Mentions are stored inside comment text as @[Name](userId) so a later rename still links the
 * right person. The composer shows plain "@Name" and converts on send.
 */
export const MENTION_RE = /@\[([^\]\n]{1,80})\]\(([a-z0-9]{10,40})\)/g;

export function mentionedIds(content: string) {
  return [...new Set([...content.matchAll(MENTION_RE)].map((m) => m[2]))];
}

/** Plain text for previews / notifications: @[Name](id) → @Name */
export const stripMentions = (content: string) => content.replace(MENTION_RE, (_, name) => `@${name}`);

export type MentionPart = { type: "text"; text: string } | { type: "mention"; name: string; id: string };

export function splitMentions(content: string): MentionPart[] {
  const parts: MentionPart[] = [];
  let last = 0;
  for (const m of content.matchAll(MENTION_RE)) {
    if (m.index! > last) parts.push({ type: "text", text: content.slice(last, m.index) });
    parts.push({ type: "mention", name: m[1], id: m[2] });
    last = m.index! + m[0].length;
  }
  if (last < content.length) parts.push({ type: "text", text: content.slice(last) });
  return parts;
}
