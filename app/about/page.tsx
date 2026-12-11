import { DetailSection, Icon } from "../ui.tsx";
import { LIBRARIES, libraryHref, parseLibrary } from "@/lib/libraries.ts";
import { getCases } from "@/lib/cases.ts";
import { notFound } from "next/navigation";

export const metadata = { title: "How it works | Memory Bank" };

export default async function About({
  searchParams,
}: {
  searchParams: Promise<{ library?: string | string[] }>;
}) {
  const query = await searchParams;
  let libraryId;
  try {
    libraryId = parseLibrary(query.library);
  } catch {
    notFound();
  }
  const library = LIBRARIES[libraryId];
  return (
    <article className="about">
      <header className="page-heading">
        <p className="eyebrow">{library.name}</p>
        <h1>How it works</h1>
        <p className="lede">
          {library.name}: use earlier work to decide what to confirm before
          agreeing to a new request.
        </p>
      </header>
      <ol className="process-map" aria-label="From request to review">
        <li>
          <Icon name="note" />
          <strong>Your request</strong>
          <span>Scope, documents, deadline</span>
        </li>
        <li>
          <Icon name="compare" />
          <strong>Compare past work</strong>
          <span>Timing, changes, people</span>
        </li>
        <li>
          <Icon name="plan" />
          <strong>Confirm before starting</strong>
          <span>Read the notes and ask</span>
        </li>
      </ol>
      <section>
        <h2>Start with the request</h2>
        <p>
          {library.requestHint} Memory Bank finds related cases within the
          selected library and compares the new work with the closest past case.
        </p>
        <p>
          Start with an example or describe your own request. If a comparison is
          unavailable, you can still browse the case library and read the
          original notes.
        </p>
      </section>
      <section>
        <h2>Read the decision, then check it</h2>
        <ul>
          <li>
            Compare working days planned and actually used. Past timing is not
            an estimate for your request.
          </li>
          <li>Confirm the questions and next steps before starting.</li>
          <li>Compare the systems, scope, constraints and review needed.</li>
        </ul>
        <p>
          Memory Bank helps review past evidence. Confirm that past conditions
          and approvals apply to the current request before acting.
        </p>
      </section>
      <section>
        <h2>Open the evidence</h2>
        <p>
          History and lessons are copied word for word from the closest case.
          Source buttons open the original notes. Read them before deciding
          whether the past work applies to this request.
        </p>
        <p>
          Check the affected paths and assumptions against the new request.
          Confirm who will review the work and whether there is time to retest.
        </p>
        <p>
          These are review prompts for this demo, not an industry checklist. “No
          similar case” means none found in this library.
        </p>
      </section>
      <section>
        <h2>What the demo contains</h2>
        <p>
          This library contains {getCases(libraryId).length} fictional cases.
          Organisations and people are invented; named external systems in
          software delivery describe context. Saved work is described in notes;
          files are not attached.
        </p>
        <p>
          Feedback can affect later suggestions. The live demo stores it in
          server memory, so it is lost on restart.
        </p>
      </section>
      <DetailSection
        title="Technical details"
        icon="info"
        className="technical"
      >
        <p>
          Search combines meaning (45%), keywords (20%) and structured work
          details (35%). Feedback can adjust the combined score by up to ±0.12.
          Labels use this final score, not meaning alone: strong match at 0.60
          or above, some overlap from 0.42 to below 0.60, no similar case below
          0.42. This is a ranking score, not a confidence percentage.
        </p>
        <p>
          I chose these weights and thresholds for the demo and checked them
          only on invented examples. Before real use, validate and tune them
          using company cases reviewed by domain experts. Recheck when the
          data, AI model or scoring method changes.
        </p>
        <p>
          AI reads the request and may suggest questions based on notes from
          similar cases. Each suggestion shows its original note so you can
          check it before asking. Code copies past case history from saved notes.
          No-precedent results show clarification questions, with no reuse plan
          or past lessons.
        </p>
        <p>
          Volume is compared only when units match. Languages must be explicitly
          stated. Request profiles, vectors and filtered suggested questions
          can be cached. Ranking and the comparison are rebuilt for each request. Partial matches show
          case checks as questions about whether they apply, without a plan.
        </p>
      </DetailSection>
      <a className="btn" href={libraryHref("/cases", libraryId)}>
        Explore the Case Library
      </a>
    </article>
  );
}
