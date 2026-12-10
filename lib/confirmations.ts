import type { RequestProfile } from "./types.ts";

// Reads a deadline straight from the client's words (no AI), e.g. "5 working days",
// "two weeks", "3 weeks", "today". Used by the client draft, which must not read the AI profile.
const NUM = "\\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|a";
// Durations that are history, not a deadline: "two days ago", "3 weeks of logs", "since 2 days", "started today".
const DEADLINE = new RegExp(
  `(?<!\\b(?:since|for|last|past|over)\\s)\\b(?:${NUM})\\s+(?:working\\s+|business\\s+)?(?:days?|weeks?)\\b(?!\\s+(?:ago|of)\\b)` +
    `|(?<!\\b(?:started|began|since|from)\\s)\\b(?:today|tomorrow)\\b`,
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
