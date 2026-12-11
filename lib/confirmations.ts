import type { RequestProfile } from "./types.ts";

// Reads a deadline straight from the client's words (no AI). Used by BOTH the on-page
// "Ask the client" list and the client draft, so the two can never disagree.
// Catches: "5 working days", "two weeks", "need them today", "by 2pm", "at 14:00",
// "by Friday", "before noon", "end of day". Skips history: "since 7am today",
// "started today", "two days ago", "3 weeks of logs".
const NUM = "\\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|a";
const HISTORY = "(?<!\\b(?:since|started|stopped|began|from)\\b[^.,;!?]{0,20})";
const TIME = "(?:\\d{1,2}(?::\\d{2})?\\s*(?:am|pm)\\b|\\d{1,2}:\\d{2}\\b|noon\\b|midday\\b)";
const DAY = "(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day|tomorrow|tonight|next week|end of (?:the )?(?:day|week|month)|eod|cob)\\b";
const DEADLINE = new RegExp(
  `(?<!\\b(?:since|for|last|past|over)\\s)\\b(?:${NUM})\\s+(?:working\\s+|business\\s+)?(?:days?|weeks?)\\b(?!\\s+(?:ago|of)\\b)` +
    `|${HISTORY}\\b(?:today|tomorrow|tonight)\\b` +
    `|${HISTORY}\\b(?:by|before|until|at)\\s+(?:${TIME}|${DAY})`,
  "i",
);
export const statesDeadline = (text: string) => DEADLINE.test(text);

// Shared client-facing confirmations. Keep these free of internal team tasks.
export function commonConfirmations(profile?: RequestProfile, hasStatedDays = false): string[] {
  return [
    "What you need us to deliver",
    "Who will review and approve it on your side",
    hasStatedDays || profile?.deadlineDays !== undefined
      ? "Whether the date can move if our checks find more work"
      : "The date you need it by",
  ];
}

// The client-facing checks, decided from the client's words only.
export const clientConfirmations = (requestText: string) => commonConfirmations(undefined, statesDeadline(requestText));
export const DATE_QUESTIONS = new Set([
  "The date you need it by",
  "Whether the date can move if our checks find more work",
]);
