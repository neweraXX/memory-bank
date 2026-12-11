import type { AnalyzeResult, PastCase } from "../lib/types.ts";
import { clientConfirmations, statesDeadline } from "../lib/confirmations.ts";

export function draftReply(result: AnalyzeResult, closestCase?: PastCase, requestText = ""): string {
  const checks = [
    ...clientConfirmations(requestText),
    ...(result.briefing.verdict === "strong precedent" ? closestCase?.askClient ?? [] : []),
  ];
  return [
    "Thank you for your request.",
    "Before we commit to a timeline, could you please confirm:",
    checks.map((text) => `- ${text}`).join("\n"),
    "Once we receive this information, we will review it and come back with a timeline we can keep.",
  ].join("\n\n");
}

// Adds a question the person chose to the draft, after the last checklist line.
// Keeps the person's own edits; does nothing if the question is already there.
export function addToReply(draft: string, question: string): string {
  const q = question.trim();
  if (!q || draft.includes(q)) return draft;
  const lines = draft.split("\n");
  let last = -1;
  lines.forEach((line, i) => { if (line.startsWith("- ")) last = i; });
  if (last === -1) return `${draft.trimEnd()}\n\n- ${q}`;
  lines.splice(last + 1, 0, `- ${q}`);
  return lines.join("\n");
}

// Presentation only: never changes the verdict, ranking or briefing.
export function decisionCopy(result: AnalyzeResult, closest?: PastCase, requestText = "") {
  const { verdict } = result.briefing;
  const days = result.profile.deadlineDays;
  const stated = statesDeadline(requestText);
  if (verdict === "no precedent")
    return {
      label: "No similar case",
      tone: "neutral",
      title: "We could not find a matching case in this library.",
      note: "Clarify the request before choosing past work to reuse.",
    };
  const partial = verdict === "partial precedent";
  const short = closest && days !== undefined && days < closest.actualDays;
  const high = result.briefing.differences.some((d) => d.risk === "high");
  return {
    label: partial
      ? "Some overlap found"
      : short || high
        ? "Needs checking"
        : "Related case found",
    tone: short || high ? "medium" : "neutral",
    title: short
      ? `Not enough evidence to promise ${days} working ${days === 1 ? "day" : "days"}`
      : partial
        ? "Check which parts of the past work carry over"
        : days === undefined
          ? stated
            ? "A deadline is stated. Check it before making a promise"
            : "Check how many working days are available before making a promise"
          : high
            ? "Resolve the open checks before making a promise"
            : "Review the past case before making a promise",
    note: short
      ? `The closest past job took ${closest.actualDays} working days. Confirm scope, review and retesting time; past timing is not an estimate.${partial ? " This is only a partial match." : ""}`
      : days === undefined
        ? `${closest ? `The closest past job took ${closest.actualDays} working days. Past timing is not an estimate for this request. ` : ""}${stated ? "Confirm the exact deadline and what can be done by then before making a promise." : "Ask how many working days are available before making a promise."}`
        : "Confirm scope, timing and who will review the work. Past timing is not an estimate.",
  };
}

export function sameWorkHistory(cases: PastCase[], type: string) {
  const same = cases.filter((c) => c.type === type);
  return same.length >= 3
    ? {
        total: same.length,
        missed: same.filter((c) => c.outcome === "Late").length,
      }
    : null;
}

export function matchReason(reason: string) {
  return reason
    .replace(/^Same kind of work: /, "Both involve ")
    .replace(/^Same system: /, "Both use ")
    .replace(/^Same additional language: /, "Both include ")
    .replace(/^Shared topics: /, "The notes also mention ")
    .replace(/[_-]/g, " ");
}

export function exampleDescription(
  libraryId: string,
  label: string,
  index: number,
) {
  if (
    libraryId === "support" &&
    label === "Mobile sync with a different response"
  )
    return "Looks close; check the error before reusing the earlier response.";
  if (
    libraryId === "support" &&
    label === "Similar totals, unrelated business decision"
  )
    return "Similar figures can look close. Check the business question before reusing.";
  if (index === 0)
    return libraryId === "forms"
      ? "A new booklet arrives mid-build. Is the deadline still realistic?"
      : libraryId === "it"
        ? "Compare the scope, timing and checks with earlier delivery work."
        : "Compare the symptoms and check what L1 can safely do next.";
  return libraryId === "forms"
    ? [
        "",
        "Compare the scope for four investor types.",
        "Review support needed before the deadline.",
        "Check the form against the booklet.",
        "Check what carries over to a different form.",
        "Explore a request outside this library.",
      ][index] || "Review the related case notes."
    : libraryId === "it"
      ? [
          "",
          "Check the access deadline and approvals.",
          "A past slowdown, with source notes.",
          "Legal is still editing the documents.",
          "Check which parts carry over.",
          "The app asks you to clarify instead of guessing.",
        ][index] || "Review the match and source notes."
      : [
          "",
          "Check how sign-in approval moves to the new phone.",
          "Partly similar: check the price effective date first.",
          "Check the app version on the field phones first.",
          "Close match: check the saved report filter first.",
          "Outside L1 work: the app asks you to clarify.",
        ][index] || "Review the match and source notes.";
}
