import { getCase } from "../../../lib/cases.ts";
import { addVote, backend, getVotes } from "../../../lib/feedback.ts";
import { LIBRARIES, parseLibrary, type LibraryId } from "../../../lib/libraries.ts";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  let libraryId: LibraryId;
  try {
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("Invalid body");
    libraryId = parseLibrary(body.library);
  } catch {
    return Response.json({ error: "Unknown library or invalid JSON body" }, { status: 400 });
  }
  const caseId = String(body.caseId ?? "");
  const workType = String(body.workType ?? "Other").slice(0, 40);
  if (!getCase(caseId, libraryId) || typeof body.useful !== "boolean" || ![...LIBRARIES[libraryId].workTypes, "Other"].includes(workType)) {
    return Response.json({ error: "Need { caseId, workType, useful: boolean }" }, { status: 400 });
  }
  await addVote(workType, caseId, body.useful, libraryId);
  return Response.json({ ok: true, backend: backend() });
}

export async function GET(req: Request) {
  try {
    const libraryId = parseLibrary(new URL(req.url).searchParams.get("library") ?? undefined);
    return Response.json({ library: libraryId, backend: backend(), votes: await getVotes(libraryId) });
  } catch {
    return Response.json({ error: "Unknown library" }, { status: 400 });
  }
}
