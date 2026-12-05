import { DemoLabel, DetailSection, Icon } from "../ui.tsx";

export const metadata = { title: "How it works · Memory Bank" };

export default function About() {
  return (
    <article className="about">
      <header className="page-heading">
        <p className="eyebrow">How it works</p>
        <h1>Find the notes. Check what still fits.</h1>
        <p className="lede">
          Old tickets and emails can save a fresh search. Memory Bank brings related form work together for your review.
        </p>
        <DemoLabel />
      </header>
      <div className="about-grid">
        <section className="panel about-card">
          <h2>
            <Icon name="search" />
            What it helps you do
          </h2>
          <ul className="plain-list">
            <li>Find an earlier form build or QA issue.</li>
            <li>See the time planned, time used and outcome.</li>
            <li>Open the source notes before reusing work.</li>
          </ul>
        </section>
        <section className="panel about-card">
          <h2>
            <Icon name="info" />
            Where its help stops
          </h2>
          <ul className="plain-list">
            <li>It does not build, test or approve your form.</li>
            <li>It cannot confirm an old condition still applies.</li>
            <li>It does not approve wording or give legal advice.</li>
          </ul>
        </section>
      </div>
      <section className="panel about-card">
        <h2>
          <Icon name="check" />
          Three checks before you reuse
        </h2>
        <ol className="about-checks">
          <li>
            <span className="step-number" aria-hidden="true">
              01
            </span>
            <div>
              <b>Read the source.</b>
              <p>
                Does the note support the suggestion? The checker confirms only that the source exists. The draft
                summary has no source links.
              </p>
            </div>
          </li>
          <li>
            <span className="step-number" aria-hidden="true">
              02
            </span>
            <div>
              <b>Compare with this booklet.</b>
              <p>
                Check the version, investor type and language. Test each affected investor type through signing, then
                change earlier answers and test again.
              </p>
            </div>
          </li>
          <li>
            <span className="step-number" aria-hidden="true">
              03
            </span>
            <div>
              <b>Confirm the next review.</b>
              <p>Ask who will check the form and whether there is time to retest.</p>
            </div>
          </li>
        </ol>
        <p className="footnote">
          Review prompts for this demo, not an industry checklist. No similar case means none found in this library.
        </p>
      </section>
      <DetailSection title="About the demo" icon="case" level={2}>
        <p>
          Kestrel Forms and all eight funds, cases and people are made up. Saved work is described in notes; files are
          not attached.
        </p>
        <p>
          Examples need a rebuilt search index and, unless precomputed, an available AI service. The Case Library can be
          browsed without them.
        </p>
        <p>
          Feedback can affect later suggestions. The live demo stores it in server memory, so it is lost on restart.
        </p>
      </DetailSection>
      <DetailSection title="Technical details" icon="info" className="technical" level={2}>
        <p>
          Search combines meaning (45%), words (20%) and structured fields (35%), with a bounded feedback adjustment.
          Existing score thresholds label close, partial or absent matches.
        </p>
        <p>
          A model extracts the request and drafts a comparison from selected cases. Source-id checks do not verify that
          the text is supported. No-precedent results show clarification questions, with no reuse plan or past lessons.
        </p>
        <p>
          Volume is compared only when units match. Languages must be explicitly stated. Caches include data and prompt
          hashes; ranking is calculated again for each request.
        </p>
      </DetailSection>
      <div className="about-footer">
        <a className="btn" href="/cases">
          Explore the Case Library
          <Icon name="arrow" />
        </a>
      </div>
    </article>
  );
}
