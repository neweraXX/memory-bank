"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import CaseDrawer, { OutcomeBadge, PersonName } from "./CaseDrawer.tsx";
import type { AnalyzeResult, Cited, Difference, PastCase } from "@/lib/types.ts";

const LABEL = {
  "strong precedent": "Found a closely related case",
  "partial precedent": "Found something partly similar",
  "no precedent": "No similar case in this library",
};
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

  useEffect(() => {
    if (result) resultRef.current?.scrollIntoView({ block: "start", behavior: "auto" });
  }, [result]);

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
      if (!res.ok) throw new Error(data.error || "Could not prepare the comparison.");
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

  const Cite = ({ id }: { id: string }) => {
    const c = byId.get(id.split("#")[0]);
    if (!c) return null;
    const entry = c.timeline.find((e) => e.id === id);
    const label = entry ? `${entry.source} · ${entry.date}` : `Case notes · ${c.id}`;
    return (
      <button
        className="cite"
        title={`${c.title}: ${label}`}
        onClick={() => setOpen({ id: c.id, highlight: entry?.id })}
      >
        {label}
      </button>
    );
  };
  const CitedList = ({ items, ordered = false }: { items: Cited[]; ordered?: boolean }) => {
    const Tag = ordered ? "ol" : "ul";
    return (
      <Tag className="cited">
        {items.map((item, i) => (
          <li key={i}>
            {item.text}
            {item.cites.map((id) => (
              <Cite key={id} id={id} />
            ))}
          </li>
        ))}
      </Tag>
    );
  };

  const b = result?.briefing;
  const hasCase = b && b.verdict !== "no precedent";
  const closest = hasCase && result ? byId.get(result.matches[0]?.caseId) : undefined;
  const reuse = hasCase ? b.reuse[0] : undefined;
  const busy = loading || Object.values(pending).some(Boolean);

  return (
    <>
      <div className="intro">
        <p className="eyebrow">Kestrel Forms · fictional team</p>
        <h1>Start a new form with past work in view.</h1>
        <p className="lede">
          Memory Bank finds past work to help you turn subscription booklets into online investor forms and check them.
        </p>
        <ol className="use-steps">
          <li>
            <b>1. Describe the request</b>
            <span>Paste a note or try an example.</span>
          </li>
          <li>
            <b>2. Compare past work</b>
            <span>See what went wrong and what may help.</span>
          </li>
          <li>
            <b>3. Open the sources</b>
            <span>Check the notes before using a suggestion.</span>
          </li>
        </ol>
        <p className="demo-label">Made-up demo data. It does not describe any real company&apos;s process.</p>
      </div>

      <section className="panel stack" aria-label="Describe new work">
        <label htmlFor="request" className="input-label">
          What do you need to build or check?
        </label>
        <textarea
          id="request"
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={loading}
          maxLength={4000}
          placeholder="For example: Our lawyer sent a new booklet halfway through the build. Two company questions changed. Can we still finish on Friday?"
        />
        <div className="samples">
          <span className="small muted">Try an example:</span>
          {samples.map((s) => (
            <button
              key={s.label}
              className="chip"
              disabled={busy}
              onClick={() => {
                setText(s.text);
                void run(s.text);
              }}
            >
              {s.label}
            </button>
          ))}
        </div>
        <div className="row spread">
          <span className="small muted">Include investor types, booklet version and deadline if you know them.</span>
          <button className="btn" disabled={busy || text.trim().length < 15} onClick={() => void run(text)}>
            {loading ? "Looking for past work…" : "Find past work"}
          </button>
        </div>
        {loading && (
          <p className="small muted" role="status">
            Looking for past cases and preparing a comparison. This can take a little time.
          </p>
        )}
        {error && (
          <div className="error" role="alert">
            {error} <a href="/cases">Browse cases</a>
          </div>
        )}
      </section>

      {result && b && (
        <div ref={resultRef} className="results stack" aria-live="polite">
          <section
            className={`panel verdict ${b.verdict === "strong precedent" ? "strong" : b.verdict === "partial precedent" ? "partial" : "none"}`}
          >
            <p className="eyebrow">{LABEL[b.verdict]}</p>
            <h2 className="glance-title">At a glance</h2>
            <div className="glance-grid">
              <div>
                <h3>Closest past case</h3>
                {closest ? (
                  <>
                    <button className="text-link" onClick={() => setOpen({ id: closest.id })}>
                      {closest.title}
                    </button>
                    <p className="small muted">
                      {closest.estimateDays} working days planned · {closest.actualDays} used ·{" "}
                      {closest.outcome.toLowerCase()}
                    </p>
                  </>
                ) : (
                  <p>No close case to rely on here. Clarify the request before planning.</p>
                )}
              </div>
              <div>
                <h3>What you may reuse</h3>
                {reuse ? (
                  <>
                    <p>
                      {reuse.artifact}
                      <Cite id={reuse.fromCase} />
                    </p>
                    <p className="small muted">{reuse.why}</p>
                  </>
                ) : (
                  <p>No reusable item suggested for this request.</p>
                )}
              </div>
              <div>
                <h3>Check before starting</h3>
                <p>
                  {b.openQuestions[0] ||
                    (hasCase && b.differences[0]?.note) ||
                    "Confirm the current booklet and test the affected investor paths."}
                </p>
              </div>
            </div>
            <p className="small muted">
              Suggestions need review. Open the source notes and compare them with your current booklet.
            </p>
          </section>

          {b.openQuestions.length > 0 && (
            <section className="panel">
              <h2>{hasCase ? "Ask before you start" : "Clarify the request first"}</h2>
              <ul className="cited">
                {b.openQuestions.map((q) => (
                  <li key={q}>{q}</li>
                ))}
              </ul>
            </section>
          )}

          {hasCase && (
            <details className="review-details">
              <summary>Review the comparison and source notes</summary>
              <div className="grid">
                <div className="stack">
                  <section className="panel">
                    <h2>Draft summary</h2>
                    <p>{b.headline}</p>
                    <p className="small muted">
                      This AI summary has no source links. Check it against the notes below.
                    </p>
                  </section>
                  {b.howItWent.length > 0 && (
                    <section className="panel">
                      <h2>How the past work went</h2>
                      <CitedList items={b.howItWent} />
                    </section>
                  )}
                  {b.differences.length > 0 && (
                    <section className="panel">
                      <h2>What needs a fresh check</h2>
                      <DiffTable diffs={b.differences} />
                    </section>
                  )}
                  {b.plan.length > 0 && (
                    <section className="panel">
                      <h2>Suggested next steps</h2>
                      <CitedList items={b.plan} ordered />
                    </section>
                  )}
                  {b.reuse.length > 0 && (
                    <section className="panel">
                      <h2>Past work to review for reuse</h2>
                      <p className="small muted">
                        These are descriptions from case notes. Files are not attached to this demo.
                      </p>
                      <ul className="cited">
                        {b.reuse.map((r) => (
                          <li key={`${r.fromCase}-${r.artifact}`}>
                            <b>{r.artifact}</b>
                            <Cite id={r.fromCase} />
                            <div>{r.why}</div>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                  {b.lessons.length > 0 && (
                    <section className="panel">
                      <h2>Lessons saved in the notes</h2>
                      <ul className="cited">
                        {b.lessons.map((l, i) => (
                          <li key={i}>
                            {l.text}
                            {l.cites.map((id) => (
                              <Cite key={id} id={id} />
                            ))}
                            {l.personLeft && (
                              <div className="small muted">From {l.from}, who has left Kestrel Forms.</div>
                            )}
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                </div>
                <aside className="panel">
                  <h2>Past cases to inspect</h2>
                  {result.matches.map((m) => {
                    const c = byId.get(m.caseId);
                    if (!c) return null;
                    return (
                      <div key={c.id} className="match">
                        <div className="row spread">
                          <span className="small muted">{c.id}</span>
                          <OutcomeBadge c={c} />
                        </div>
                        <h3>
                          <button onClick={() => setOpen({ id: c.id })}>{c.title}</button>
                        </h3>
                        <p className="small">
                          Owner: <PersonName p={c.owner} />
                          <br />
                          {c.estimateDays} working days planned · {c.actualDays} used
                        </p>
                        <div className="vote">
                          <span>Useful for this request?</span>
                          {[true, false].map((value) => (
                            <button
                              key={String(value)}
                              className={votes[c.id] === value ? "picked" : ""}
                              disabled={pending[c.id] || votes[c.id] !== undefined}
                              onClick={() => void vote(c.id, value)}
                            >
                              {value ? "Yes" : "No"}
                            </button>
                          ))}
                        </div>
                        <p className="small muted" role="status">
                          {voteMessages[c.id]}
                        </p>
                      </div>
                    );
                  })}
                  <p className="footnote">
                    Feedback may adjust later suggestions. In the live demo it is stored in server memory and is lost on
                    restart.
                  </p>
                </aside>
              </div>
            </details>
          )}

          <details className="panel technical">
            <summary>Technical details</summary>
            <p className="small">
              Source checks only confirm that cited ids exist in the selected cases. They do not check that the text is
              supported. {result.droppedCitations} source references or items removed.
            </p>
            <p className="small">
              Model: {result.model}.{" "}
              {result.cached
                ? "Served from cache."
                : `Processing time: ${(Object.values(result.timingsMs).reduce((a, n) => a + n, 0) / 1000).toFixed(1)} seconds.`}
            </p>
            <p className="small">Extracted request: {JSON.stringify(result.profile)}</p>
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
          </details>
        </div>
      )}
      {open && byId.get(open.id) && (
        <CaseDrawer c={byId.get(open.id)!} highlight={open.highlight} onClose={() => setOpen(null)} />
      )}
    </>
  );
}

function DiffTable({ diffs }: { diffs: Difference[] }) {
  const order = { high: 0, medium: 1, low: 2 };
  const sorted = [...diffs].sort((a, b) => order[a.risk] - order[b.risk]);
  return (
    <>
      <table className="diff">
        <thead>
          <tr>
            <th>Concern level</th>
            <th>What changed</th>
            <th>In the past case</th>
            <th>In this request</th>
            <th>What to check</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((d, i) => (
            <tr key={i}>
              <td>
                <span className={`badge ${d.risk}`}>{d.risk}</span>
              </td>
              <td>
                <b>{d.dimension}</b>
              </td>
              <td>{d.before}</td>
              <td>{d.now}</td>
              <td>{d.note}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="diff-mobile">
        {sorted.map((d, i) => (
          <div key={i} className="diff-card">
            <div className="row">
              <span className={`badge ${d.risk}`}>{d.risk}</span>
              <b>{d.dimension}</b>
            </div>
            <p>
              <span className="muted">Past case:</span> {d.before}
              <br />
              <span className="muted">This request:</span> {d.now}
            </p>
            <p>
              <b>Check:</b> {d.note}
            </p>
          </div>
        ))}
      </div>
    </>
  );
}
