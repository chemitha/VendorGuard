export interface EmojiEntry {
  emoji: string;
  shortcode: string;
  aliases?: string[];
}

export const EMOJI_CATALOG: EmojiEntry[] = [
  // Faces & Expressions
  { emoji: "😄", shortcode: "smile", aliases: ["happy", "joyful"] },
  { emoji: "😊", shortcode: "blush", aliases: ["smiling", "warm"] },
  { emoji: "😃", shortcode: "smiley", aliases: ["grin"] },
  { emoji: "😁", shortcode: "grin", aliases: ["beaming"] },
  { emoji: "😅", shortcode: "sweat_smile", aliases: ["relief", "phew"] },
  { emoji: "😂", shortcode: "joy", aliases: ["laugh", "lol", "tears"] },
  { emoji: "🤣", shortcode: "rofl", aliases: ["laughing"] },
  { emoji: "🥲", shortcode: "smiling_face_with_tear", aliases: ["bittersweet"] },
  { emoji: "😉", shortcode: "wink", aliases: ["blink"] },
  { emoji: "😍", shortcode: "heart_eyes", aliases: ["love"] },
  { emoji: "🥰", shortcode: "smiling_face_with_hearts", aliases: ["adore"] },
  { emoji: "😎", shortcode: "sunglasses", aliases: ["cool"] },
  { emoji: "🤔", shortcode: "thinking", aliases: ["hmm", "consider"] },
  { emoji: "😐", shortcode: "neutral_face", aliases: ["meh"] },
  { emoji: "😮", shortcode: "open_mouth", aliases: ["surprised", "wow"] },
  { emoji: "😯", shortcode: "hushed", aliases: ["whoa"] },
  { emoji: "😪", shortcode: "sleepy", aliases: ["tired"] },
  { emoji: "😔", shortcode: "pensive", aliases: ["disappointed"] },
  { emoji: "😢", shortcode: "cry", aliases: ["sad", "tear"] },
  { emoji: "😭", shortcode: "sob", aliases: ["crying", "tears"] },
  { emoji: "😤", shortcode: "triumph", aliases: ["frustrated"] },
  { emoji: "😟", shortcode: "worried", aliases: ["concerned"] },
  { emoji: "😰", shortcode: "cold_sweat", aliases: ["anxious", "urgent"] },
  { emoji: "🙏", shortcode: "pray", aliases: ["please", "thanks", "thankyou"] },

  // Gestures & People
  { emoji: "👍", shortcode: "thumbsup", aliases: ["+1", "yes", "approve", "ok"] },
  { emoji: "👎", shortcode: "thumbsdown", aliases: ["-1", "no", "reject"] },
  { emoji: "👌", shortcode: "ok_hand", aliases: ["perfect", "good"] },
  { emoji: "🤝", shortcode: "handshake", aliases: ["deal", "agree", "partner"] },
  { emoji: "👏", shortcode: "clap", aliases: ["bravo", "congrats"] },
  { emoji: "🙌", shortcode: "raised_hands", aliases: ["celebrate", "hurray"] },
  { emoji: "👋", shortcode: "wave", aliases: ["hello", "hi", "hey"] },
  { emoji: "✌️", shortcode: "v", aliases: ["peace"] },
  { emoji: "☝️", shortcode: "point_up", aliases: ["note"] },
  { emoji: "👉", shortcode: "point_right", aliases: ["arrow", "next"] },

  // Hearts & Emphasis
  { emoji: "❤️", shortcode: "heart", aliases: ["love", "red_heart"] },
  { emoji: "🧡", shortcode: "orange_heart", aliases: ["heart"] },
  { emoji: "💛", shortcode: "yellow_heart", aliases: ["heart"] },
  { emoji: "💚", shortcode: "green_heart", aliases: ["heart"] },
  { emoji: "💙", shortcode: "blue_heart", aliases: ["heart"] },
  { emoji: "💜", shortcode: "purple_heart", aliases: ["heart"] },
  { emoji: "🔥", shortcode: "fire", aliases: ["hot", "flame", "urgent"] },
  { emoji: "✨", shortcode: "sparkles", aliases: ["magic", "new", "clean"] },
  { emoji: "⭐", shortcode: "star", aliases: ["favorite"] },
  { emoji: "🌟", shortcode: "star2", aliases: ["glowing"] },
  { emoji: "💯", shortcode: "100", aliases: ["perfect", "hundred"] },
  { emoji: "🎉", shortcode: "tada", aliases: ["party", "congrats"] },
  { emoji: "🚀", shortcode: "rocket", aliases: ["launch", "fast"] },
  { emoji: "💡", shortcode: "bulb", aliases: ["idea", "tip"] },
  { emoji: "👀", shortcode: "eyes", aliases: ["look", "review"] },

  // Compliance, Status & Email / Business
  { emoji: "✅", shortcode: "white_check_mark", aliases: ["check", "done", "verified", "approved"] },
  { emoji: "☑️", shortcode: "ballot_box_with_check", aliases: ["checked", "task"] },
  { emoji: "✔️", shortcode: "heavy_check_mark", aliases: ["checkmark"] },
  { emoji: "❌", shortcode: "x", aliases: ["cross", "failed", "blocked"] },
  { emoji: "⚠️", shortcode: "warning", aliases: ["warn", "alert", "caution"] },
  { emoji: "🚨", shortcode: "rotating_light", aliases: ["siren", "urgent", "emergency"] },
  { emoji: "🛑", shortcode: "octagonal_sign", aliases: ["stop", "hold"] },
  { emoji: "❗", shortcode: "exclamation", aliases: ["important"] },
  { emoji: "❓", shortcode: "question", aliases: ["help"] },
  { emoji: "🔒", shortcode: "lock", aliases: ["locked", "hold", "freeze", "secure"] },
  { emoji: "🔓", shortcode: "unlock", aliases: ["unlocked", "released", "open"] },
  { emoji: "🛡️", shortcode: "shield", aliases: ["protect", "compliance", "verified"] },
  { emoji: "📄", shortcode: "page_facing_up", aliases: ["doc", "document", "pdf", "file"] },
  { emoji: "📋", shortcode: "clipboard", aliases: ["checklist", "audit"] },
  { emoji: "📑", shortcode: "bookmark_tabs", aliases: ["policy", "coi"] },
  { emoji: "🧾", shortcode: "receipt", aliases: ["invoice", "billing"] },
  { emoji: "📎", shortcode: "paperclip", aliases: ["attach", "attachment"] },
  { emoji: "✉️", shortcode: "envelope", aliases: ["email", "mail"] },
  { emoji: "📩", shortcode: "envelope_with_arrow", aliases: ["send", "inbound"] },
  { emoji: "📬", shortcode: "mailbox_with_mail", aliases: ["inbox"] },
  { emoji: "📅", shortcode: "date", aliases: ["calendar", "schedule", "expiry"] },
  { emoji: "⏰", shortcode: "alarm_clock", aliases: ["clock", "deadline", "urgent"] },
  { emoji: "⏳", shortcode: "hourglass_flowing_sand", aliases: ["pending", "waiting"] },
  { emoji: "🏢", shortcode: "office", aliases: ["company", "vendor"] },
  { emoji: "💼", shortcode: "briefcase", aliases: ["business", "work"] },
  { emoji: "📈", shortcode: "chart_with_upwards_trend", aliases: ["growth", "chart"] },
  { emoji: "🔔", shortcode: "bell", aliases: ["notify", "alert"] },
  { emoji: "🔗", shortcode: "link", aliases: ["url", "portal"] },
];

const EXACT_MAP = new Map<string, string>();
for (const entry of EMOJI_CATALOG) {
  EXACT_MAP.set(entry.shortcode.toLowerCase(), entry.emoji);
  if (entry.aliases) {
    for (const alias of entry.aliases) {
      const key = alias.toLowerCase();
      if (!EXACT_MAP.has(key)) {
        EXACT_MAP.set(key, entry.emoji);
      }
    }
  }
}

export function findExactEmoji(code: string): string | null {
  return EXACT_MAP.get(code.trim().toLowerCase()) || null;
}

export function searchEmojis(query: string): EmojiEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return EMOJI_CATALOG.slice(0, 14);

  const exactMatches: EmojiEntry[] = [];
  const prefixMatches: EmojiEntry[] = [];
  const partialMatches: EmojiEntry[] = [];

  for (const entry of EMOJI_CATALOG) {
    const code = entry.shortcode.toLowerCase();
    const aliases = entry.aliases?.map((a) => a.toLowerCase()) || [];

    if (code === q || aliases.includes(q)) {
      exactMatches.push(entry);
    } else if (code.startsWith(q) || aliases.some((a) => a.startsWith(q))) {
      prefixMatches.push(entry);
    } else if (code.includes(q) || aliases.some((a) => a.includes(q))) {
      partialMatches.push(entry);
    }
  }

  return [...exactMatches, ...prefixMatches, ...partialMatches].slice(0, 16);
}

let EMOJI_CHAR_REGEX: RegExp | null = null;
try {
  EMOJI_CHAR_REGEX = new RegExp("[\\p{Emoji_Presentation}\\p{Extended_Pictographic}]", "u");
} catch {
  EMOJI_CHAR_REGEX = null;
}

/**
 * Returns true if the character immediately preceding `:` is a valid trigger boundary:
 * - Start of string / line
 * - Whitespace or opening punctuation (`(`, `[`, `{`, `"`, `'`)
 * - Another Unicode emoji (or trailing variation selector / ZWJ / keycap modifier)
 * Returns false right after normal alphanumeric / word characters (`guys:cry`, `10:30`, `https:`).
 */
export function isValidEmojiTriggerBoundary(prefix: string): boolean {
  if (prefix.length === 0) return true;
  const codePoints = Array.from(prefix);
  const prev = codePoints[codePoints.length - 1];
  if (!prev) return true;

  if (/^[\s(\[{"']$/.test(prev)) return true;

  const cp = prev.codePointAt(0) ?? 0;
  if (
    cp === 0xfe0f ||
    cp === 0xfe0e ||
    cp === 0x200d ||
    cp === 0x20e3 ||
    (cp >= 0x1f000 && cp <= 0x1faff) ||
    (cp >= 0x2600 && cp <= 0x27bf) ||
    (cp >= 0x2300 && cp <= 0x23ff)
  ) {
    return true;
  }

  if (EMOJI_CHAR_REGEX && EMOJI_CHAR_REGEX.test(prev)) {
    return true;
  }

  return false;
}

/**
 * Detects a completed `:shortcode:` right before the caret.
 */
export function detectClosingShortcode(
  textBeforeCaret: string,
  fallbackPrefix = ""
): {
  startOffset: number;
  endOffset: number;
  emoji: string;
} | null {
  const match = /(:([a-zA-Z0-9_+-]{1,28}):)$/.exec(textBeforeCaret);
  if (!match) return null;
  const prefix = match.index > 0 ? textBeforeCaret.slice(0, match.index) : fallbackPrefix;
  if (!isValidEmojiTriggerBoundary(prefix)) return null;

  const fullToken = match[1];
  const code = match[2];
  const emoji = findExactEmoji(code);
  if (!emoji) return null;

  const endOffset = textBeforeCaret.length;
  const startOffset = endOffset - fullToken.length;
  return { startOffset, endOffset, emoji };
}

/**
 * Detects an in-progress `:query` right before the caret (minimum 1 char after `:`).
 */
export function detectPartialEmojiQuery(
  textBeforeCaret: string,
  fallbackPrefix = ""
): {
  query: string;
  startOffset: number;
  endOffset: number;
} | null {
  const match = /(:([a-zA-Z0-9_+-]{1,24}))$/.exec(textBeforeCaret);
  if (!match) return null;
  const prefix = match.index > 0 ? textBeforeCaret.slice(0, match.index) : fallbackPrefix;
  if (!isValidEmojiTriggerBoundary(prefix)) return null;

  const fullToken = match[1];
  const query = match[2];
  const endOffset = textBeforeCaret.length;
  const startOffset = endOffset - fullToken.length;
  return { query, startOffset, endOffset };
}
