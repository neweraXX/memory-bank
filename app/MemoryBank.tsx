"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import CaseDrawer, { OutcomeBadge, PersonName } from "./CaseDrawer.tsx";
import { DemoLabel, DetailSection, Icon, WorkDays, niceDate } from "./ui.tsx";
import type { AnalyzeResult, Cited, Difference, PastCase } from "@/lib/types.ts";

const LABEL = {
  "strong precedent": "Found a closely related case",
  "partial precedent": "Found something partly similar",
  "no precedent": "No similar case in this library",
};
const EXAMPLE_DESCRIPTIONS = [
  "Check what changed halfway through a build.",
  "Find past work for four investor types.",
  "Help blocked investors before the deadline.",
  "Compare the form with every booklet page.",
  "See what transfers to a different kind of form.",
  "See a request outside this form library.",
];
const pct = (value: number) => `${Math.round(value * 100)}%`;

export default function MemoryBank({
  cases,
  samples,
}: {
  cases: PastCase[];
  samples: { label: string; text: string }[];
}) {
  const byId = useMemo(() => new Map(cases.map((c) => [c.id, c])), [cases]);
  const [text, setText] = useState("");
  const [result, setResult] = useState<AnalyzeResult | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const running = useRef(false);
  const [open, setOpen] = useState<{ id: string; highlight?: string } | null>(null);
  const [votes, setVotes] = useState<Record<string, boolean>>({});
  const pendingVotes = useRef(new Set<string>());
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const [voteMessages, setVoteMessages] = useState<Record<string, string>>({});
  const resultRef = useRef<HTMLDivElement>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (result) {
      resultHeading.current?.focus({ preventScroll: true });
      resultRef.current?.scrollIntoView({ block: "start", behavior: "auto" });
    }
  }, [result]);
  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);

  async function run(input: string) {
    if (running.current || pendingVotes.current.size) return;
    running.current = true;
    setLoading(true);
    setResult(null);
    setError("");
    setVotes({});
    setVoteMessages({});
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: input }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not prepare the comparison. Try again or browse the cases.");
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      running.current = false;
      setLoading(false);
    }
  }

  async function vote(caseId: string, useful: boolean) {
    if (!result || pendingVotes.current.has(caseId) || votes[caseId] !== undefined) return;
    pendingVotes.current.add(caseId);
    setPending((v) => ({ ...v, [caseId]: true }));
    setVoteMessages((v) => ({ ...v, [caseId]: "Sending…" }));
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ caseId, workType: result.profile.type, useful }),
      });
      if (!res.ok) throw new Error("Feedback was not saved. Please try again.");
      const data = await res.json();
      setVotes((v) => ({ ...v, [caseId]: useful }));
      setVoteMessages((v) => ({
        ...v,
        [caseId]:
          data.backend === "memory"
            ? "Received for now. It is lost when the server restarts."
            : "Feedback saved. It may affect later case suggestions.",
      }));
    } catch {
      setVoteMessages((v) => ({ ...v, [caseId]: "Feedback was not saved. Please try again." }));
    } finally {
      pendingVotes.current.delete(caseId);
      setPending((v) => ({ ...v, [caseId]: false }));
    }
  }

  function sourceButton(id: string) {
    const c = byId.get(id.split("#")[0]);
    if (!c) return null;
    const entry = c.timeline.find((e) => e.id === id);
    const label = entry
      ? `${entry.source.charAt(0).toUpperCase()}${entry.source.slice(1)} · ${niceDate(entry.date)}`
      : `Case notes · ${c.id}`;
    return (
      <button
        key={id}
        className="cite"
        title={`${c.title}: ${label}`}
        onClick={() => setOpen({ id: c.id, highlight: entry?.id })}
      >
        <Icon name="note" />
        {label}
      </button>
    );
  }
  function citedList(items: Cited[], ordered = false) {
    const Tag = ordered ? "ol" : "ul";
    return (
      <Tag className="cited">
        {items.map((item, i) => (
          <li key={i}>
            <p>{item.text}</p>
            <div className="source-links">{item.cites.map(sourceButton)}</div>
          </li>
        ))}
      </Tag>
    );
  }

  const b = result?.briefing;
  const hasCase = b && b.verdict !== "no precedent";
  const closest = hasCase && result ? byId.get(result.matches[0]?.caseId) : undefined;
  const reuse = hasCase ? b.reuse[0] : undefined;
  const highRisk = hasCase ? b.differences.find((d) => d.risk === "high") : undefined;
  const busy = loading || Object.values(pending).some(Boolean);

  return (
    <>
      <header className="intro">
        <p className="eyebrow">Kestrel Forms / Form build &amp; QA</p>
        <h1>Before you start, see how a similar job went.</h1>
        <p className="lede">
          Paste a new request about an online investor form. Get the closest past job, what you can reuse, and what to check first.
        </p>
        <ol className="use-steps">
          <li>
            <span className="step-number" aria-hidden="true">
              01
            </span>
            <div>
              <b>Paste a request</b>
              <span className="step-copy">Or start with an example.</span>
            </div>
          </li>
          <li>
            <span className="step-number" aria-hidden="true">
              02
            </span>
            <div>
              <b>See what happened last time</b>
              <span className="step-copy">Time used, issues and saved work.</span>
            </div>
          </li>
          <li>
            <span className="step-number" aria-hidden="true">
              03
            </span>
            <div>
              <b>Check before you start</b>
              <span className="step-copy">Read the notes. Confirm what fits.</span>
            </div>
          </li>
        </ol>
        <DemoLabel />
      </header>

      <div className="workspace">
        <form
          className="panel request-panel"
          onSubmit={(event) => {
            event.preventDefault();
            void run(text);
          }}
          aria-label="Describe new work"
        >
          <label htmlFor="request" className="input-label">
            What do you need to build or check?
          </label>
          <p className="input-hint" id="request-hint">
            Include the booklet version, investor types and deadline if you know them.
          </p>
          <textarea
            id="request"
            value={text}
            onChange={(e) => setText(e.target.value)}
            readOnly={loading}
            maxLength={4000}
            aria-describedby="request-hint"
            placeholder="Example: Our lawyer sent a new booklet halfway through the build. Two company questions changed. Can we still finish on Friday?"
          />
          <div className="request-actions">
            <span className="small">A short note is enough.</span>
            <button type="submit" className="btn" disabled={busy || text.trim().length < 15}>
              <Icon name="search" />
              Find past work
            </button>
          </div>
          {loading && (
            <div className="progress" role="status" aria-live="polite">
              <ol aria-label="Request progress">
                <li>
                  <span className="progress-dot" aria-hidden="true">
                    ✓
                  </span>
                  Request received
                </li>
                <li aria-current="step">
                  <span className="progress-dot" aria-hidden="true">
                    2
                  </span>
                  Finding and comparing past work
                </li>
                <li>
                  <span className="progress-dot" aria-hidden="true">
                    3
                  </span>
                  Ready for your review
                </li>
              </ol>
              <p>This can take about 20 seconds. Keep this page open.</p>
            </div>
          )}
          {error && (
            <div ref={errorRef} className="error" role="alert" tabIndex={-1}>
              <p>{error}</p>
              <div className="row">
                <button className="chip" type="button" onClick={() => void run(text)}>
                  Try again
                </button>
                <a href="/cases">Browse cases</a>
              </div>
            </div>
          )}
        </form>

        <section aria-labelledby="examples-title">
          <div className="examples-heading">
            <h2 id="examples-title">Try a request</h2>
            <span className="small muted">{samples.length} examples</span>
          </div>
          <div className="sample-grid">
            {samples.map((s, i) => (
              <button
                key={s.label}
                className={`sample-card ${i === 0 ? "featured" : ""}`}
                aria-label={s.label}
                disabled={busy}
                onClick={() => {
                  setText(s.text);
                  void run(s.text);
                }}
              >
                {i === 0 && (
                  <>
                    <span className="sample-tag">Start here</span>
                    <Icon name="arrow" />
                  </>
                )}
                <strong>{s.label}</strong>
                <span>{EXAMPLE_DESCRIPTIONS[i] || "Compare this request with the case notes."}</span>
              </button>
            ))}
          </div>
        </section>
      </div>

      {result && b && (
        <div className="results" ref={resultRef}>
          <header className="result-heading">
            <div>
              <p className="eyebrow" role="status">
                {LABEL[b.verdict]}
              </p>
              <h2 ref={resultHeading} tabIndex={-1}>
                At a glance
              </h2>
            </div>
            <a href="#request" className="chip">
              Edit request
            </a>
          </header>
          <div className="glance-grid">
            <section className="glance-card">
              <h3>
                <Icon name="case" />
                Closest past case
              </h3>
              {closest ? (
                <>
                  <button className="text-link" onClick={() => setOpen({ id: closest.id })}>
                    {closest.title}
                  </button>
                  <p className="small muted">
                    {closest.estimateDays} working days planned · {closest.actualDays} used
                  </p>
                  <OutcomeBadge c={closest} />
                </>
              ) : (
                <p>No close case to rely on here. Clarify the request before planning.</p>
              )}
            </section>
            <section className="glance-card">
              <h3>
                <Icon name="reuse" />
                Past work to review
              </h3>
              {reuse ? (
                <>
                  <p>{reuse.artifact}</p>
                  <div className="source-links">{sourceButton(reuse.fromCase)}</div>
                  <p className="small muted">{reuse.why}</p>
                  <p className="small muted">Files are not attached to this demo.</p>
                </>
              ) : (
                <p>No reusable item suggested for this request.</p>
              )}
            </section>
            <section className="glance-card">
              <h3>
                <Icon name="check" />
                Check first
              </h3>
              {highRisk ? (
                <>
                  <p>
                    <strong>
                      {DIFF_WORDS[highRisk.dimension]?.title ?? highRisk.dimension}: {highRisk.now}
                    </strong>
                  </p>
                  <p className="small muted">Last time: {highRisk.before}</p>
                  {b.openQuestions[0] && <p className="small">Also ask: {b.openQuestions[0]}</p>}
                </>
              ) : (
                <p>
                  {b.openQuestions[0] ||
                    (hasCase && b.differences[0]?.note) ||
                    "Confirm the current booklet and test the affected investor paths."}
                </p>
              )}
            </section>
          </div>
          {hasCase && (
          <p className="review-note">
            <Icon name="info" />
            <span>Open the source notes and check each suggestion against your current booklet.</span>
          </p>
          )}

          <section className="result-sections" aria-labelledby="comparison-title">
            <h2 id="comparison-title">{hasCase ? "Review the comparison" : "Clarify the request first"}</h2>
            {hasCase && b.differences.length > 0 && (
              <DetailSection title="What may affect this request" icon="compare" open count={b.differences.length}>
                <DifferenceCards diffs={b.differences} closestId={closest?.id} source={sourceButton} />
              </DetailSection>
            )}
            {b.openQuestions.length > 0 && (
              <DetailSection
                title="Questions before you start"
                icon="check"
                open={!hasCase}
                count={b.openQuestions.length}
              >
                <ul className="cited">
                  {b.openQuestions.map((q) => (
                    <li key={q}>{q}</li>
                  ))}
                </ul>
              </DetailSection>
            )}
            {hasCase && (
              <>
                {b.howItWent.length > 0 && (
                  <DetailSection title="What happened last time" icon="note">
                    {citedList(b.howItWent)}
                  </DetailSection>
                )}
                {b.plan.length > 0 && (
                  <DetailSection title="Suggested next steps" icon="plan">
                    {citedList(b.plan, true)}
                  </DetailSection>
                )}
                {b.reuse.length > 0 && (
                  <DetailSection title="Saved work to review" icon="reuse">
                    <p className="muted">Descriptions from case notes. Files are not attached to this demo.</p>
                    <ul className="cited">
                      {b.reuse.map((r) => (
                        <li key={`${r.fromCase}-${r.artifact}`}>
                          <h4>{r.artifact}</h4>
                          <p>{r.why}</p>
                          <div className="source-links">{sourceButton(r.fromCase)}</div>
                        </li>
                      ))}
                    </ul>
                  </DetailSection>
                )}
                {b.lessons.length > 0 && (
                  <DetailSection title="Lessons from the notes" icon="people">
                    <ul className="cited">
                      {b.lessons.map((l, i) => (
                        <li key={i}>
                          <p>{l.text}</p>
                          <div className="source-links">{l.cites.map(sourceButton)}</div>
                          {l.personLeft && <p className="small muted">From {l.from}, who has left Kestrel Forms.</p>}
                        </li>
                      ))}
                    </ul>
                  </DetailSection>
                )}
                <DetailSection title="Similar past cases" icon="case" count={Math.min(3, result.matches.length)}>
                  <div className="case-list">
                    {result.matches.slice(0, 3).map((m) => {
                      const c = byId.get(m.caseId);
                      if (!c) return null;
                      return (
                        <article key={c.id} className="case-card matched-card">
                          <div>
                            <div className="case-card-header">
                              <span className="small muted">{c.id}</span>
                              <OutcomeBadge c={c} />
                            </div>
                            <h4 className="case-card-title">
                              <button className="text-link" onClick={() => setOpen({ id: c.id })}>
                                {c.title}
                              </button>
                            </h4>
                            <p className="case-card-meta">
                              Owner: <PersonName p={c.owner} />
                            </p>
                          </div>
                          <WorkDays planned={c.estimateDays} actual={c.actualDays} />
                          <div className="vote">
                            <p>Useful for this request?</p>
                            <div className="row">
                              {[true, false].map((value) => (
                                <button
                                  key={String(value)}
                                  className={`chip ${votes[c.id] === value ? "picked" : ""}`}
                                  aria-pressed={votes[c.id] === value}
                                  disabled={pending[c.id] || votes[c.id] !== undefined}
                                  onClick={() => void vote(c.id, value)}
                                >
                                  {value ? "Yes" : "No"}
                                </button>
                              ))}
                            </div>
                            <p className="vote-message" role="status">
                              {voteMessages[c.id]}
                            </p>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                  <p className="footnote">
                    Feedback may adjust later suggestions. The live demo stores it in server memory, so it is lost on
                    restart.
                  </p>
                </DetailSection>
                <DetailSection title="Summary to check" icon="note">
                  <p>{b.headline}</p>
                  <p className="small muted">This AI summary has no source links. Check it against the case notes.</p>
                </DetailSection>
              </>
            )}
            <DetailSection title="Technical details" icon="info" className="technical">
              <p>
                Source checks confirm that cited ids exist, not that the text is supported. {result.droppedCitations}{" "}
                source references or items removed.
              </p>
              <p>
                Model: {result.model}.{" "}
                {result.cached
                  ? "Served from cache."
                  : `Processing time: ${(Object.values(result.timingsMs).reduce((a, n) => a + n, 0) / 1000).toFixed(1)} seconds.`}
              </p>
              {result.matches.map((m) => (
                <div key={m.caseId} className="technical-match">
                  <b>{m.caseId}</b> · score {pct(m.score)}
                  <div className="signals">
                    <span>meaning {pct(m.signals.semantic)}</span>
                    <span>words {pct(m.signals.keyword)}</span>
                    <span>facts {pct(m.signals.attributes)}</span>
                    <span>feedback {pct(m.signals.feedback)}</span>
                  </div>
                  <p className="small muted">{m.matchedOn.join(" · ")}</p>
                </div>
              ))}
            </DetailSection>
          </section>
        </div>
      )}
      {open && byId.get(open.id) && (
        <CaseDrawer c={byId.get(open.id)!} highlight={open.highlight} onClose={() => setOpen(null)} />
      )}
    </>
  );
}

// Plain-language headings for the rule-based rows. AI rows keep their own title.
const DIFF_WORDS: Record<string, { title: string; before: string; now: string | null }> = {
  Deadline: { title: "Time available", before: "Last time", now: "This time" },
  People: { title: "Someone who knew this has left", before: "Who", now: "Today" },
  "Track record": { title: "How it went last time", before: "Result", now: null },
};

function DifferenceCards({
  diffs,
  closestId,
  source,
}: {
  diffs: Difference[];
  closestId?: string;
  source: (id: string) => ReactNode;
}) {
  const order = { high: 0, medium: 1, low: 2 };
  const sorted = [...diffs].sort((a, b) => order[a.risk] - order[b.risk]);
  return (
    <ul className="difference-list">
      {sorted.map((d, i) => (
        <li className="difference-card" key={i}>
          <header>
            <h4>{DIFF_WORDS[d.dimension]?.title ?? d.dimension}</h4>
            <span className={`badge ${d.risk}`}>{d.risk.charAt(0).toUpperCase() + d.risk.slice(1)} concern</span>
          </header>
          <dl className="difference-values">
            <div>
              <dt>{DIFF_WORDS[d.dimension]?.before ?? "In the past case"}</dt>
              <dd>{d.before}</dd>
            </div>
            {DIFF_WORDS[d.dimension]?.now !== null && (
              <div>
                <dt>{DIFF_WORDS[d.dimension]?.now ?? "In this request"}</dt>
                <dd>{d.now}</dd>
              </div>
            )}
          </dl>
          <p className="difference-check">
            <b>What to check</b>
            {d.note}
          </p>
          <div className="source-links">
            {(d.cites?.length ? d.cites : closestId && d.source === "rule" ? [closestId] : []).map(source)}
          </div>
        </li>
      ))}
    </ul>
  );
}
