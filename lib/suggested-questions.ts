import { getCases } from "./cases.ts";
import { getSuggestions, putSuggestions, suggestionKey } from "./cache.ts";
import { THRESHOLDS } from "./thresholds.ts";
import { chatJson } from "./llm.ts";
import type { LibraryId } from "./libraries.ts";
import type { Match, SuggestedQuestion } from "./types.ts";

export const QUESTION_PROMPT = `Ask what is still missing to decide whether a date can be promised. Questions must be about the NEW request and follow the lessons in the supplied notes. Do not recount or mention past work. Return JSON only: {"questions":[{"question":"One short English question?","noteId":"the exact supplied note id"}]}. Return at most four questions.`;

export function filterSuggestedQuestions(raw: unknown, notes: { id: string; author: string; forbiddenNames?: string[] }[]): SuggestedQuestion[] {
  const rows = raw && typeof raw === "object" && Array.isArray((raw as { questions?: unknown }).questions)
    ? (raw as { questions: unknown[] }).questions
    : Array.isArray(raw) ? raw : [];
  const allowed = new Map(notes.map((note) => [note.id, note.author]));
  const names = [...new Set(notes.flatMap((note) => [note.author, ...(note.forbiddenNames ?? [])]).filter(Boolean))];
  const ids = [...allowed.keys()];
  const starts = /^(?:Can|Could|Will|Is|Are|Who|Which|What|When|How|Do you|Does)\b/i;
  const result: SuggestedQuestion[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const question = (row as { question?: unknown }).question;
    const noteId = (row as { noteId?: unknown }).noteId;
    if (typeof question !== "string" || typeof noteId !== "string" || !allowed.has(noteId)) continue;
    const q = question.trim();
    if (q.length > 200 || !starts.test(q) || !q.endsWith("?") || (q.match(/\?/g)?.length ?? 0) !== 1 || /[.!]/.test(q)) continue;
    if (/\b(?:last time|previously|past|again|already)\b/i.test(q)) continue;
    if (/\b(?:KF|KST|SUP)-\d+\b/i.test(q) || ids.some((id) => q.toLowerCase().includes(id.toLowerCase()))) continue;
    if (names.some((name) => q.toLowerCase().includes(name.toLowerCase()))) continue;
    const key = q.toLowerCase().replace(/\s+/g, " ");
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({ question: q, noteId });
    if (result.length === 4) break;
  }
  return result;
}

export async function suggestQuestions(request: string, matches: Match[], verdict: string, libraryId: LibraryId): Promise<SuggestedQuestion[]> {
  const cases = matches.filter((m) => m.score >= THRESHOLDS.partial).slice(0, 3)
    .map((match) => ({ match, past: getCases(libraryId).find((c) => c.id === match.caseId)! }));
  if (!cases.length) return [];
  const people = cases.flatMap(({ past }) => [past.owner.name, ...past.team.map((person) => person.name)]);
  const notes = cases.flatMap(({ past }) => past.timeline.map((note, i) => ({
    id: note.id, date: note.date, author: note.author, text: note.text,
    forbiddenNames: people,
  })));
  const key = suggestionKey(request, cases.map(({ match }) => ({ id: match.caseId, score: match.score })), verdict, QUESTION_PROMPT, libraryId);
  const cached = getSuggestions(key);
  if (cached !== undefined) {
    putSuggestions(key, cached as Parameters<typeof putSuggestions>[1]); // keeps it in the next precompute dump
    return filterSuggestedQuestions(cached, notes);
  }
  try {
    const { data } = await chatJson<{ questions?: unknown }>([
      { role: "system", content: QUESTION_PROMPT },
      { role: "user", // Only what the model needs: the name list stays here for the filter.
      content: JSON.stringify({
        newRequest: request,
        notes: notes.map(({ id, date, text }) => ({ id, date, text })),
        lessons: cases.flatMap(({ past }) => past.lessons),
      }) },
    ], { timeoutMs: 8_000, singleAttempt: true });
    const filtered = filterSuggestedQuestions(data, notes);
    putSuggestions(key, filtered);
    return filtered;
  } catch {
    return [];
  }
}
