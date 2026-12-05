export const metadata = { title: "How it works · Memory Bank" };

export default function About() {
  return (
    <article className="stack about">
      <p className="eyebrow">From booklet to form</p>
      <h1>Find the past work. Check what still fits.</h1>
      <p className="lede">
        A new booklet arrives. A lawyer sends another version. An investor cannot reach signing. The useful notes may be
        in an old ticket, an email or a chat with someone who has left.
      </p>
      <p className="demo-label">Made-up demo data. It does not describe any real company&apos;s process.</p>
      <section className="panel">
        <h2>What Memory Bank helps you do</h2>
        <ol className="cited">
          <li>
            <b>Describe the work.</b> Paste the request. Include the booklet version, investor types and deadline if you
            know them.
          </li>
          <li>
            <b>Find a related case.</b> See the time planned, time used and what went wrong. A similar case is a
            starting point for review.
          </li>
          <li>
            <b>Check before reusing.</b> Open the ticket, email, chat or note. Compare its questions and paths with your
            current booklet.
          </li>
        </ol>
      </section>
      <section className="panel">
        <h2>What it does not do</h2>
        <p>
          It does not build or test the investor form for you, approve wording or give legal advice. It cannot confirm
          that an old condition belongs in a new booklet.
        </p>
        <p>
          Its suggestions can be wrong. A source button means the source exists. You still need to read it to check
          whether it supports the suggestion. The draft summary has no source links.
        </p>
        <p>
          If no similar case is found in this library, it shows questions to clarify the request. That does not mean the
          team has never done the work.
        </p>
      </section>
      <section className="panel">
        <h2>A quick way to check a suggestion</h2>
        <ul className="cited">
          <li>Open its source. Does the note say what the suggestion claims?</li>
          <li>Check the booklet version, investor type and language. What changed?</li>
          <li>Test the affected path through signing, including changing earlier answers.</li>
          <li>Ask who will review the new form and whether the deadline allows time for another check.</li>
        </ul>
        <p className="small muted">These are review prompts for this demo, not an industry checklist.</p>
      </section>
      <section className="panel">
        <h2>About this demo</h2>
        <p>
          Kestrel Forms and all eight cases, funds and people are made up. Reusable items are descriptions in case
          notes; their files are not attached.
        </p>
        <p>
          Examples need a rebuilt search index. They also need an available AI service unless matching results have been
          precomputed. You can browse the Case Library without them.
        </p>
        <p>
          Feedback can affect later case suggestions. The live demo uses server memory, so feedback is lost when the
          server restarts.
        </p>
      </section>
      <details className="panel technical">
        <summary>Technical details</summary>
        <p>
          A model extracts work type, named tools, volume, deadline and explicitly stated languages. Search combines
          meaning (45%), words (20%) and structured fields (35%), plus a bounded feedback adjustment.
        </p>
        <p>
          Code uses the existing score thresholds to label a close, partial or absent match. Rules compare volume only
          when units match, available time with past actual time, and other recorded differences.
        </p>
        <p>
          A model drafts the comparison from selected cases. The checker removes unknown source ids and items without a
          valid id; it does not verify whether a valid source supports a claim. The model name, timing and scores are
          available under Technical details in each result.
        </p>
        <p>
          Cached entries include data and prompt hashes. Ranking is calculated again for each request. Feedback storage
          supports memory, a local file or Redis, depending on configuration.
        </p>
      </details>
      <a href="/cases">Explore the eight cases →</a>
    </article>
  );
}
