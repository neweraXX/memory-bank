import { analyze } from "../../../lib/analyze.ts";
import { parseLibrary, type LibraryId } from "../../../lib/libraries.ts";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_CHARS = 4000;

export async function POST(req: Request) {
  let text = "";
  let libraryId: LibraryId;
  try {
    const body = await req.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("Invalid body");
    libraryId = parseLibrary(body.library);
    text = body.text;
  } catch {
    return Response.json({ error: "Need JSON { text, library? }; library must be forms, it or support." }, { status: 400 });
  }
  text = String(text ?? "").trim();
  if (text.length < 15)
    return Response.json({ error: "Describe the request in at least a sentence." }, { status: 400 });
  if (text.length > MAX_CHARS)
    return Response.json({ error: `Keep it under ${MAX_CHARS} characters.` }, { status: 400 });

  try {
    return Response.json(await analyze(text, { libraryId }));
  } catch (err) {
    console.error("analyze failed", err);
    const setup = err instanceof Error && err.message.startsWith("Case index is not ready.");
    return Response.json(
      {
        error: setup
          ? "The selected library is waiting for its search index. You can still browse the Case Library."
          : "Could not prepare the comparison. Please try again later or browse the Case Library.",
      },
      { status: 503 },
    );
  }
}
