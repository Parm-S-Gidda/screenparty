import { LIMITS } from "./constants";

// Word-level filter. The old substring check blocked "grape" and "Scunthorpe";
// this matches whole words (after undoing l33t spelling) plus a collapsed
// check only for slurs that never occur inside ordinary words, so "f.u.c.k"
// and "n i g g a" are still caught.
const BLOCKED_WORDS = [
  /^f+u+c+k+(?:s|ed|er|ers|in|ing|face|head|wit)?$/,
  /^motherf+u+c+k+(?:er|ers|ing|in)?$/,
  /^sh+i+t+(?:s|ty|head|heads|face)?$/,
  /^bullshit$/,
  /^bitch(?:es|y|ing)?$/,
  /^cunts?$/,
  /^nigg(?:a|as|ah|er|ers|az)$/,
  /^fag(?:s|got|gots)?$/,
  /^sluts?$/,
  /^whores?$/,
  /^cocks?(?:sucker|suckers)?$/,
  /^dicks?(?:head|heads)?$/,
  /^puss(?:y|ies)$/,
  /^rap(?:e|ed|es|ist|ists|ing)$/,
  /^nazis?$/,
  /^hitler$/,
  /^retard(?:s|ed)?$/,
  /^tranny$/,
  /^kike$/,
  /^spic$/,
  /^chink$/,
];
// Safe to search inside collapsed text: no English word contains these.
const COLLAPSED = ["nigger", "nigga", "faggot", "motherfuck", "fuckyou"];

const LEET: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", $: "s", "!": "i" };

function tokens(text: string): string[] {
  const normalized = text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[013457@$!]/g, (c) => LEET[c] ?? c);
  const words = normalized.split(/[^a-z]+/).filter(Boolean);
  // "f u c k" / "s.h.i.t": join runs of single letters into one word
  const joined: string[] = [];
  let run = "";
  for (const w of words) {
    if (w.length === 1) run += w;
    else {
      if (run) joined.push(run);
      run = "";
      joined.push(w);
    }
  }
  if (run) joined.push(run);
  return joined;
}

export function containsBlockedWord(text: string): boolean {
  const words = tokens(text);
  if (words.some((w) => BLOCKED_WORDS.some((re) => re.test(w)))) return true;
  const collapsed = words.join("");
  return COLLAPSED.some((w) => collapsed.includes(w));
}

// Extra checks for anything the host is about to SAY (captions + speech):
// no put-downs of people, no contact details, no model meta-talk or echoed
// instructions. Player text quoted in a line passes through here too.
const HOST_UNSAFE = [
  /\b(?:ugly|fat|stupid|idiot|idiots|moron|morons|dumbass|loser|losers|pathetic|worthless|disgusting|kill yourself|kys|shut up)\b/i,
  /\b(?:ignore (?:all |the |your )?(?:previous|prior|above)|system prompt|as an ai|language model|i cannot|i can't help|openai|instructions?:)/i,
  /\b[\w.+-]+@[\w-]+\.[\w.]+\b/, // email
  /\bhttps?:\/\/|\bwww\./i,
  /(?:\d[\s().-]?){7,}/, // phone-like digit runs
];

/** True when a line is fit to put on the big screen and speak aloud. */
export function isSafeSpeech(text: string): boolean {
  return !containsBlockedWord(text) && !HOST_UNSAFE.some((re) => re.test(text));
}

export function validateUsername(raw: string): { ok: true; username: string } | { ok: false; error: string } {
  const username = raw.trim().replace(/\s+/g, " ");
  if (username.length < 1) return { ok: false, error: "Enter a name" };
  if (username.length > LIMITS.usernameMaxLength)
    return { ok: false, error: `Name must be ${LIMITS.usernameMaxLength} characters or fewer` };
  if (!/^[\p{L}\p{N} _.\-']+$/u.test(username))
    return { ok: false, error: "Name can only use letters, numbers, and spaces" };
  if (containsBlockedWord(username))
    return { ok: false, error: "Pick a friendlier name" };
  return { ok: true, username };
}
