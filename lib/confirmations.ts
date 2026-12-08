import type { RequestProfile } from "./types.ts";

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
