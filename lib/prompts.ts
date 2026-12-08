import { WORK_TYPES } from "./types.ts";
import { LIBRARIES, type LibraryId } from "./libraries.ts";

// These exact prompts are included in the profile cache fingerprint.
export const PROFILE_PROMPT = `You extract a request for Kestrel Forms, a made-up team that turns fund subscription booklets into online investor forms and checks them.
All cases, people and funds in this demo are fictional. Do not describe their decisions as industry practice or legal requirements.
Return JSON with exactly these keys:
- summary: one short sentence in plain English
- type: one of ${JSON.stringify([...WORK_TYPES, "Other"])}. Use Other for unrelated work, including event surveys or marketing website translation.
- systems: only tools explicitly named in the request; empty array if none
- volume: number of pages, questions or investors explicitly stated, else null
- volumeUnit: the stated unit (pages, questions, investors), else null. Never convert between units.
- deadlineDays: working days available if stated or inferable (2 weeks = 10), else null
- languages: human languages explicitly named only, else null. Never infer language from names, offices or countries.
- region: region only if explicitly stated, else null
- tags: 3 to 8 short lowercase topics such as branching, investor type, document version, missing question, signature, conditional required field
Never invent numbers or assume a booklet language.`;

export function profilePrompt(libraryId: LibraryId = "forms") {
  if (libraryId === "forms") return PROFILE_PROMPT;
  const library = LIBRARIES[libraryId];
  return `Extract a request in this context: ${library.context}
Return JSON with exactly: summary (one plain sentence), type (one of ${JSON.stringify([...library.workTypes, "Other"])}; Other for unrelated work), systems (only explicitly named tools), volume (explicit positive number or null), volumeUnit (explicit unit or null; typical units: ${library.volumeUnits.join(", ")}; never convert), deadlineDays (working days available, 2 weeks = 10, or null), languages (explicit human languages only or null), region (only explicitly stated or null), tags (3 to 8 short lowercase topics).
Never invent facts, numbers, causes or constraints. Distinguish application incidents from requests for new delivery or business policy decisions. Similar words alone do not establish applicable precedent.`;
}
