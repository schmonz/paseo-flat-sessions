const WAITING_HEADING =
  /^[\s>#*_\-\d.]*((still )?(waiting|blocked) (on|for) you\b|(what )?I need from you\b|needed from you\b|your turn\b|action needed\b)/im;
const WAITING =
  /\b((a?waiting|blocked)( for| on)? (you\b|your\b|the (maintainer|user)\b)|needs? (your|you to)\b|(once|whenever) you\b|when you(['’]re| are) (ready|done|back)\b|(is|it['’]s) your (call|turn|decision)\b|up to you\b)/i;
const REQUEST =
  /(^|[,:;(]\s*|\b(please|and|then|just|or)\s+)[*_"“]*((give|send|show|tell|paste|get) me\b|let me know\b)/i;
const REPLY_WITH = /(^|[,:;(]\s*|\b(please|and|then|just|or)\s+)[*_]*(say|reply|answer|type)\s+(["“'‘*]|with\b|yes\b|go\b)/i;
const DENIAL = /\b(nothing|no longer|not|never|without|don['’]t|doesn['’]t|isn['’]t)\b[^,;]*\b(need|needs|needed|wait|waiting|blocked)\b/i;

function sentenceAsksUser(sentence: string): boolean {
  if (/\?[*_"'”’)\]]*$/.test(sentence)) return true;
  if (REPLY_WITH.test(sentence)) return true;
  if (DENIAL.test(sentence)) return false;
  if (WAITING.test(sentence)) return true;
  // "Tell me if it breaks" is an offer, not something the session is waiting for.
  return REQUEST.test(sentence) && !/\bif\b/i.test(sentence);
}

// True when a session's last message leaves the user something to answer or do.
export function asksUser(message: string): boolean {
  const text = message
    .replace(/```[\s\S]*?(```|$)/g, "")
    .replace(/`[^`\n]*`/g, "code")
    .replace(/https?:\/\/[^\s)]+/g, "link");
  if (WAITING_HEADING.test(text)) return true;
  const last = text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .at(-1);
  if (!last) return false;
  return last
    .split(/(?<=[.!?][*_"'”’)\]]*)\s+|\n+/)
    .some((sentence) => sentenceAsksUser(sentence.trim().replace(/^([-*]|\d+\.)\s+/, "")));
}

type TimelineMessage = { type: string; text?: unknown };

export function lastMessageAsksUser(items: readonly TimelineMessage[]): boolean {
  const last = items.filter((item) => item.type === "assistant_message" || item.type === "user_message").at(-1);
  return last?.type === "assistant_message" && typeof last.text === "string" && asksUser(last.text);
}
