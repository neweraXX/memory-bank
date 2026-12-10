import { caseLabel } from "./labels.ts";
import { commonConfirmations } from "./confirmations.ts";
import { compare } from "./diff.ts";
import type { LibraryId } from "./libraries.ts";
import type { Briefing, PastCase, RequestProfile } from "./types.ts";

// Every sentence comes from saved case data or a fixed rule/template.
export function buildBriefing(
  profile: RequestProfile,
  verdict: Briefing["verdict"],
  closest?: PastCase,
  libraryId: LibraryId = "forms",
): Briefing {
  const common = commonConfirmations(profile);
  const base: Briefing = {
    verdict,
    headline: "No similar case was found in this library.",
    howItWent: [], differences: [], plan: [], reuse: [], lessons: [],
    openQuestions: common,
  };
  if (verdict === "no precedent" || !closest) return base;
  const partial = verdict === "partial precedent";
  const askClient = closest.askClient ?? [];
  const teamChecks = closest.teamChecks ?? [];
  const notes = closest.timeline.filter((_, i, all) => i === 0 || i === all.length - 1);
  return {
    ...base,
    headline: `${partial ? "Some overlap found. Check the differences before reusing this case. " : ""}Past case: ${closest.title} (${caseLabel(closest.id)}) — estimated ${closest.estimateDays} working ${closest.estimateDays === 1 ? "day" : "days"}, took ${closest.actualDays}; ${closest.outcome}.`,
    howItWent: notes.map((e) => ({ text: e.text, cites: [e.id], date: e.date, author: e.author })),
    differences: compare(profile, closest, libraryId),
    lessons: closest.lessons.map((text) => ({ text, cites: [closest.id], from: closest.id, personLeft: false })),
    reuse: closest.artifacts.map((a) => ({ artifact: a.name, fromCase: closest.id, why: a.summary })),
    plan: partial ? [] : [
      ...askClient.map((text) => ({ text: capitalize(text), cites: [closest.id], confirmationType: "Ask the client" as const })),
      ...teamChecks.map((text) => ({ text: capitalize(text), cites: [closest.id], confirmationType: "Team check" as const })),
    ],
    openQuestions: [...common, ...(partial ? [
      ...askClient.map((text) => `Ask the client: ${text} — check whether this applies`),
      ...teamChecks.map((text) => `Team check: ${text} — check whether this applies`),
    ] : [])],
  };
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
