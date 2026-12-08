// "What's different this time": rule-based comparison between a new request and a
// past case. Deterministic on purpose: these are the checks an experienced
// teammate would run, and they must not depend on the model's mood.

import { caseLabel } from "./labels.ts";
import { getCases } from "./cases.ts";
import type { LibraryId } from "./libraries.ts";
import type { Difference, PastCase, RequestProfile } from "./types.ts";

const fmt = (n: number) => n.toLocaleString("en-US");
const lc = (xs: string[] = []) => xs.map((x) => x.toLowerCase());

export function compare(p: RequestProfile, c: PastCase, libraryId: LibraryId = "forms"): Difference[] {
  const cases = getCases(libraryId);
  const knownSystems = new Set(cases.flatMap((c) => lc(c.attributes.systems)));
  const out: Difference[] = [];
  const a = c.attributes;

  // Volume
  if (
    p.volume &&
    a.volume &&
    p.volumeUnit &&
    a.volumeUnit &&
    p.volumeUnit.trim().toLowerCase() === a.volumeUnit.trim().toLowerCase()
  ) {
    const ratio = p.volume / a.volume;
    if (ratio >= 1.5) {
      out.push({
        dimension: "Volume",
        before: `${fmt(a.volume)} ${a.volumeUnit ?? ""}`.trim(),
        now: `${fmt(p.volume)} ${p.volumeUnit ?? ""}`.trim(),
        risk: ratio >= 3 ? "high" : "medium",
        note: `${ratio.toFixed(1)}x the volume of ${caseLabel(c.id)}. Check how much extra build and review time this needs.`,
        source: "rule",
      });
    }
  }

  // Systems
  const newSystems = lc(p.systems).filter((s) => !lc(a.systems).includes(s));
  for (const s of newSystems) {
    const everDone = knownSystems.has(s);
    const label = p.systems.find((x) => x.toLowerCase() === s) ?? s;
    out.push({
      dimension: "Systems",
      before: a.systems.join(", ") || "Not recorded",
      now: label,
      risk: everDone ? "medium" : "high",
      note: everDone
        ? `${label} was not recorded in ${caseLabel(c.id)}, but appears in other past cases. Check those too.`
        : `${label} is not covered in this library. Ask what needs to be checked before estimating.`,
      source: "rule",
    });
  }

  // Deadline
  if (p.deadlineDays) {
    if (p.deadlineDays < c.actualDays) {
      out.push({
        dimension: "Deadline",
        before: `It needed ${c.actualDays} working ${c.actualDays === 1 ? "day" : "days"} (planned: ${c.estimateDays})`,
        now: `Only ${p.deadlineDays} working days`,
        risk: "high",
        note: "Less time than the past job took: a reason to check scope, review and retesting before promising a date. Past timing is not an estimate for this request.",
        source: "rule",
      });
    } else if (a.deadlineDays && p.deadlineDays < a.deadlineDays * 0.7) {
      out.push({
        dimension: "Deadline",
        before: `${a.deadlineDays} days given`,
        now: `${p.deadlineDays} days given`,
        risk: "medium",
        note: `Tighter timeline than ${caseLabel(c.id)}, with less room for another review or retest.`,
        source: "rule",
      });
    }
  } else {
    out.push({
      dimension: "Deadline",
      before: `It needed ${c.actualDays} working ${c.actualDays === 1 ? "day" : "days"} (planned: ${c.estimateDays})`,
      now: "Not stated",
      risk: "medium",
      note: "Ask how many working days are available before promising a date. The past job's timing is a reason to check, not an estimate for this request.",
      source: "rule",
    });
  }

  // Languages explicitly stated in the request
  const nonEn = (xs?: string[]) => lc(xs).filter((l) => l !== "english");
  const newLangs = nonEn(p.languages).filter((l) => !nonEn(a.languages).includes(l));
  if (newLangs.length) {
    out.push({
      dimension: "Languages",
      before: a.languages?.join(", ") || "Not recorded",
      now: p.languages?.join(", ") ?? newLangs.join(", "),
      risk: nonEn(a.languages).length ? "medium" : "high",
      note: libraryId === "forms"
        ? `Additional language compared with ${caseLabel(c.id)}. Confirm who supplies and reviews the wording, then check questions, instructions and paths.`
        : `Additional language compared with ${caseLabel(c.id)}. Confirm data encoding, sample records and who can review them; do not assume the previous checks cover this request.`,
      source: "rule",
    });
  }

  // Region / residency
  if (p.region && a.region && !sameRegion(p.region, a.region)) {
    out.push({
      dimension: "Region",
      before: a.region,
      now: p.region,
      risk: /residen|only|gdpr|singapore|eu/i.test(p.region) ? "medium" : "low",
      note: libraryId === "forms"
        ? "Different region. Ask whether this changes the supplied booklet or the review needed for this request."
        : "Different region. Confirm residency constraints, the application region and the review needed for this request.",
      source: "rule",
    });
  }

  // People: knowledge walking out of the door
  const leftPeople = [c.owner, ...c.team].filter((x) => x.status === "left");
  if (leftPeople.length) {
    const stayed = [c.owner, ...c.team].filter((x) => x.status === "active");
    out.push({
      dimension: "People",
      before: leftPeople.map((x) => `${x.name} (${x.role})`).join(", "),
      now: "no longer at the company",
      risk: "medium",
      note: stayed.length
        ? `${leftPeople[0].name} has left. Read the saved notes; ${stayed.map((x) => x.name).join(", ")} also worked on it and may add context.`
        : `Nobody who worked on ${caseLabel(c.id)} is still here. Read the timeline and lessons carefully.`,
      source: "rule",
    });
  }

  // History: how the past case actually ended
  if (c.outcome !== "On time") {
    const over = c.actualDays - c.estimateDays;
    out.push({
      dimension: "Track record",
      before: `${c.outcome}${over > 0 ? `, ${over} ${over === 1 ? "day" : "days"} longer than planned` : ""}`,
      now: "New request; outcome not known",
      risk: c.outcome === "Escalated" || c.outcome === "Cancelled" ? "high" : "medium",
      note: "The similar job did not go to plan. Read its lessons before you promise a date.",
      source: "rule",
    });
  }

  return out;
}

function sameRegion(x: string, y: string) {
  const key = (s: string) => s.toLowerCase().split(/[\s(]/)[0];
  return key(x) === key(y);
}
