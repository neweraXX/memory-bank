// Loads the case library and resolves people. In a real deployment this module
// is the only thing that changes: point it at Jira / Zendesk / SharePoint exports.

import { LIBRARY_DATA } from "./library-data.ts";
import { LIBRARY_IDS, type LibraryId } from "./libraries.ts";
import type { PastCase, Person, TimelineEntry } from "./types.ts";

type RawCase = Omit<PastCase, "owner" | "team" | "timeline"> & {
  owner: string;
  team: string[];
  timeline: Omit<TimelineEntry, "id">[];
};

function loadCases(libraryId: LibraryId): PastCase[] {
  const { cases, people: rawPeople } = LIBRARY_DATA[libraryId];
  const people = rawPeople as Record<string, Person>;
  const person = (name: string): Person => people[name] ?? { name, role: "Unknown", status: "active" };
  return (cases as RawCase[]).map((c) => ({
    ...c,
    owner: person(c.owner),
    team: c.team.map(person),
    timeline: c.timeline
      .map((e, i) => ({ ...e, id: `${c.id}#${i + 1}` }))
      .sort((a, b) => a.date.localeCompare(b.date)),
  }));
}

const libraries = Object.fromEntries(LIBRARY_IDS.map((id) => [id, loadCases(id)])) as Record<LibraryId, PastCase[]>;
export const getCases = (libraryId: LibraryId = "forms") => libraries[libraryId];
export const CASES = getCases(); // Backwards-compatible forms default.

const byLibrary = Object.fromEntries(LIBRARY_IDS.map((id) => [id, new Map(getCases(id).map((c) => [c.id, c]))])) as Record<LibraryId, Map<string, PastCase>>;

export function getCase(id: string, libraryId: LibraryId = "forms") {
  return byLibrary[libraryId].get(id);
}

// Every id an answer is allowed to cite: case ids and timeline entry ids.
export const getCitableIds = (libraryId: LibraryId = "forms") => new Set<string>(getCases(libraryId).flatMap((c) => [c.id, ...c.timeline.map((e) => e.id)]));
export const CITABLE_IDS = getCitableIds();

// The text we search over. Request + what happened + lessons: people search with
// the words of a new request, so the client's own words matter most.
export function caseText(c: PastCase) {
  return [
    c.title,
    `Type: ${c.type}. Client: ${c.client.name} (${c.client.segment}, ${c.client.industry}).`,
    `Request: ${c.request}`,
    `Systems: ${c.attributes.systems.join(", ") || "none"}. Tags: ${c.attributes.tags.join(", ")}.`,
    c.attributes.languages ? `Languages: ${c.attributes.languages.join(", ")}.` : "",
    c.attributes.region ? `Region: ${c.attributes.region}.` : "",
    `Resolution: ${c.resolution}`,
    `Lessons: ${c.lessons.join(" ")}`,
    c.timeline.map((e) => e.text).join(" "),
  ]
    .filter(Boolean)
    .join("\n");
}
