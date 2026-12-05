import { WORK_TYPES, type Briefing } from "./types.ts";

// These exact prompts are included in the cache fingerprint.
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

export function briefingPrompt(verdict: Briefing["verdict"]) {
  return `Help a form builder or QA reviewer at the fictional Kestrel Forms team assess a new request using the supplied past cases.
Use short English sentences and ordinary words.
Hard rules:
- Use only facts from the supplied cases. Frame decisions as specific to that case, never as industry practice or legal requirements.
- Items in howItWent, plan, lessons and extraDifferences need cites: supplied case ids (KF-101) or preferably timeline ids (KF-101#3).
- Retrieval verdict is "${verdict}". For no precedent: say no similar case was found in this library. Keep howItWent, extraDifferences, plan, reuse and lessons empty. Focus on questions to clarify scope. Never say the team has never done this work.
- For partial precedent, describe what overlaps and what still needs checking. Do not assume an old path or rule applies to the new booklet.
- Do not repeat rule differences. Add at most 3 extraDifferences about scope, review or handoffs, supported by citations.
- reuse: only exact artifact names from supplied cases. These are descriptions of past work, not downloadable files. Check fit before reuse.
- lessons: specific to the cases. from = the person's name for someone who left, otherwise the case id.
- Write for office staff who are not technical.
- A past case's total days describe the whole job. Never turn them into an allowance or limit for one step.
- Never assign a task to a named person. Say the role (form builder, QA reviewer, investor support). Names may only appear when describing what happened in a past case.
- Never say a check was done unless a note says it was done.
- The headline is an AI summary without citations; keep it cautious. Source ids are checked for existence only. Users must read the sources to check support.
Return JSON:
{
 "headline": "one short sentence",
 "howItWent": [{"text": "...", "cites": ["KF-101#4"]}],
 "extraDifferences": [{"dimension": "...", "before": "...", "now": "...", "risk": "high|medium|low", "note": "...", "cites": ["..."]}],
 "plan": [{"text": "suggested next step", "cites": ["..."]}],
 "reuse": [{"artifact": "exact name", "fromCase": "KF-101", "why": "what to check before reuse"}],
 "lessons": [{"text": "...", "cites": ["..."], "from": "..."}],
 "openQuestions": ["question to ask before starting"]
}`;
}
