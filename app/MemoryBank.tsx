"use client";

import { caseLabel } from "@/lib/labels.ts";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import CaseDrawer, { OutcomeBadge, PersonName } from "./CaseDrawer.tsx";
import { DetailSection, Icon, WorkDays, niceDate } from "./ui.tsx";
import type { AnalyzeResult, Cited, PastCase } from "@/lib/types.ts";
import {
  CaseHistory,
  ClientReply,
  DaysChart,
  LoadingSteps,
  ReuseDocuments,
} from "./ReviewVisuals.tsx";
import { LIBRARIES, libraryHref, type LibraryId } from "@/lib/libraries.ts";
import { THRESHOLDS } from "@/lib/thresholds.ts";
import { clientConfirmations, DATE_QUESTIONS, statesDeadline } from "@/lib/confirmations.ts";
import {
  decisionCopy,
  draftReply,
  exampleDescription,
  matchReason,
  sameWorkHistory,
} from "./presentation.ts";

const SAMPLE_KIND: Record<string, { label: string; cls: string }> = {
  "strong precedent": { label: "Close match", cls: "kind-close" },
  "partial precedent": { label: "Partly similar", cls: "kind-partial" },
  "no precedent": { label: "No similar case", cls: "kind-none" },
};

// Near-miss examples: they look close on purpose, so no outcome tag is promised.
const TRICKY_EXAMPLES = new Set<string>([]);

const VERDICT_ICON = {
  "needs-checking": "info",
  partial: "compare",
  related: "case",
  "no-match": "search",
} as const;

// Thumb icons (Lucide, ISC licence).
const THUMB_UP_HAND =
  "M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z";
const THUMB_DOWN_HAND =
  "M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88Z";

const TABS = [
  "Timeline",
  "Last time vs this time",
  "Lessons",
  "Other similar cases",
] as const;
type Tab = (typeof TABS)[number];
const TOPIC_WORDS: Record<string, string> = {
  Deadline: "Time available",
  People: "Who knows the work",
  "Track record": "Last result",
};
const pct = (value: number) => `${Math.round(value * 100)}%`;

export default function MemoryBank({
  libraryId,
  cases,
  samples,
}: {
  libraryId: LibraryId;
  cases: PastCase[];
  samples: { label: string; text: string; expectVerdict?: string }[];
  preview?: { caseId: string; current?: number };
}) {
  const library = LIBRARIES[libraryId];
  const byId = useMemo(() => new Map(cases.map((c) => [c.id, c])), [cases]);
  const [text, setText] = useState("");
  const [result, setResult] = useState<AnalyzeResult | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<Tab>("Timeline");
  const running = useRef(false);
  const [open, setOpen] = useState<{ id: string; highlight?: string } | null>(
    null,
  );
  const [votes, setVotes] = useState<Record<string, boolean>>({});
  const [addedQuestions, setAddedQuestions] = useState<string[]>([]);
  const pendingVotes = useRef(new Set<string>());
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const [voteMessages, setVoteMessages] = useState<Record<string, string>>({});
  const resultRef = useRef<HTMLDivElement>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const requestInput = useRef<HTMLTextAreaElement>(null);
  const requestFocus = useRef(false);
  useEffect(() => {
    if (!result && requestFocus.current) {
      requestInput.current?.focus();
      requestFocus.current = false;
    }
  }, [result]);
  useEffect(() => {
    if (result) {
      resultHeading.current?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: "auto" });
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
    setAddedQuestions([]);
    setVoteMessages({});
    setTab("Timeline");
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: input, library: libraryId }),
      });
      const data = await res.json();
      if (!res.ok)
        throw new Error(
          data.error ||
            "Could not prepare the comparison. Try again or browse the cases.",
        );
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      running.current = false;
      setLoading(false);
    }
  }

  async function vote(caseId: string, useful: boolean) {
    if (
      !result ||
      pendingVotes.current.has(caseId) ||
      votes[caseId] !== undefined
    )
      return;
    pendingVotes.current.add(caseId);
    setPending((v) => ({ ...v, [caseId]: true }));
    setVoteMessages((v) => ({ ...v, [caseId]: "Sending…" }));
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          caseId,
          workType: result.profile.type,
          useful,
          library: libraryId,
        }),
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
      setVoteMessages((v) => ({
        ...v,
        [caseId]: "Feedback was not saved. Please try again.",
      }));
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
      ? `${entry.source.charAt(0).toUpperCase()}${entry.source.slice(1)}, ${niceDate(entry.date)}`
      : `${caseLabel(c.id)} notes`;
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
  // Same items as the count, split by who has to act.
  function checkGroups() {
    const rows = confirmations.map((item) => {
      const team = item.confirmationType === "Team check" || item.text.startsWith("Team check: ");
      const text = item.text
        .replace(/^(Ask the client|Team check): /, "")
        .replace(/ — check whether this applies$/, " (if it applies)");
      return { team, text, cites: item.cites };
    });
    return [false, true].map((team) => {
      const group = rows.filter((r) => r.team === team);
      const cites = [...new Set(group.flatMap((r) => r.cites))];
      return group.length ? (
        <div className="check-group" key={String(team)}>
          <h3>{team ? "Team checks" : "Ask the client"}</h3>
          <ul>
            {group.map((r) => <li key={r.text}>{r.text}</li>)}
          </ul>
          {cites.length > 0 && <div className="source-links">{cites.map(sourceButton)}</div>}
        </div>
      ) : null;
    });
  }

  function citedList(items: (Cited & { attribution?: string[] })[]) {
    return (
      <ul className="cited">
        {items.map((item, i) => (
          <li key={i}>
            {item.date && item.author && (
              <p className="small muted">{niceDate(item.date)} · {item.author}</p>
            )}
            {item.confirmationType && <p className="small muted">{item.confirmationType}</p>}
            <p>{item.text}</p>
            <div className="source-links">{item.cites.map(sourceButton)}</div>
            {item.attribution?.map((person) => (
              <p key={person} className="small muted">
                {person}
              </p>
            ))}
          </li>
        ))}
      </ul>
    );
  }
  const b = result?.briefing;
  const hasCase = b && b.verdict !== "no precedent";
  const closest =
    hasCase && result ? byId.get(result.matches[0]?.caseId) : undefined;
  const busy = loading || Object.values(pending).some(Boolean);
  const copy = result ? decisionCopy(result, closest, text) : null;
  const verdictKind: keyof typeof VERDICT_ICON = !result
    ? "related"
    : result.briefing.verdict === "no precedent"
      ? "no-match"
      : result.briefing.verdict === "partial precedent"
        ? "partial"
        : copy?.tone === "medium"
          ? "needs-checking"
          : "related";
  // Merge exact repeated advice, retaining citations and attribution.
  const key = (value: string) =>
    value
      .trim()
      .toLowerCase()
      .replace(/[.!?]+$/, "");
  const confirmations: (Cited & { attribution?: string[] })[] = [];
  for (const item of [
    ...(b?.openQuestions ?? []).map((q) => ({
      // The date question comes from the client's words, exactly as in the draft.
      text: DATE_QUESTIONS.has(q) ? clientConfirmations(text)[2] : q,
      cites: [] as string[],
    })),
    ...(hasCase ? b.plan : []),
  ]) {
    const existing = confirmations.find(
      (row) => key(row.text) === key(item.text),
    );
    if (existing)
      existing.cites = [...new Set([...existing.cites, ...item.cites])];
    else confirmations.push({ ...item, cites: [...item.cites] });
  }
  if (hasCase)
    for (const lesson of b.lessons) {
      const row = confirmations.find(
        (item) => key(item.text) === key(lesson.text),
      );
      if (row) {
        row.cites = [...new Set([...row.cites, ...lesson.cites])];
        row.attribution = [
          ...(row.attribution ?? []),
          `From ${caseLabel(lesson.from)}${lesson.personLeft ? ", who has left the team" : ""}.`,
        ];
      }
    }
  const diffs = hasCase
    ? [...b.differences].sort(
        (a, z) =>
          ({ high: 0, medium: 1, low: 2 })[a.risk] -
          { high: 0, medium: 1, low: 2 }[z.risk],
      )
    : [];
  const qualifyingIds = new Set(result?.matches.filter((m) => m.score >= THRESHOLDS.partial).map((m) => m.caseId));
  const history = result && hasCase
    ? sameWorkHistory(cases, result.profile.type)
    : null;
  const otherMatches =
    result?.matches.slice(0, 3).filter((m) => m.caseId !== closest?.id && m.score >= THRESHOLDS.partial) ?? [];
  const people = closest
    ? [closest.owner, ...closest.team].filter(
        (p, i, all) => all.findIndex((x) => x.name === p.name) === i,
      )
    : [];

  function editRequest(clear = false) {
    if (busy) return;
    setResult(null);
    setError("");
    setAddedQuestions([]);
    if (clear) setText("");
    requestFocus.current = true;
  }
  function feedbackControls(caseId: string) {
    return (
      <div className="vote">
        <div className="row">
          <span className="small">Useful for this request?</span>
          {[true, false].map((value) => (
            <button
              key={String(value)}
              type="button"
              className={`vote-btn ${value ? "up" : "down"}`}
              aria-label={value ? "Useful" : "Not useful"}
              title={value ? "Useful" : "Not useful"}
              aria-pressed={votes[caseId] === value}
              disabled={pending[caseId] || votes[caseId] !== undefined}
              onClick={() => void vote(caseId, value)}
            >
              <svg
                viewBox="0 0 24 24"
                width="20"
                height="20"
                aria-hidden="true"
                focusable="false"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path className="vote-hand" d={value ? THUMB_UP_HAND : THUMB_DOWN_HAND} />
                <path className="vote-cuff" d={value ? "M7 10v12" : "M17 14V2"} />
              </svg>
            </button>
          ))}
        </div>
        <p className="vote-message small muted" role="status">
          {voteMessages[caseId]}
        </p>
      </div>
    );
  }
  function metric(
    label: string,
    value: number,
    badge: string,
    note: ReactNode,
    tone = "neutral",
    role: "request" | "past" | "checks" = "past",
  ) {
    return (
      <article className="metric-card card" data-role={role}>
        <div className="row spread">
          <p className="small muted">{label}</p>
          <span className={`badge ${tone}`}>{badge}</span>
        </div>
        <p className="metric-value">{value}</p>
        <p className="small">{note}</p>
      </article>
    );
  }

  return (
    <>
      {!result && (
        <>
          <header className="page-heading">
            <p className="eyebrow">{library.name}</p>
            <h1>
              {libraryId === "forms"
                ? "Check a form request"
                : libraryId === "it"
                  ? "Check a software request"
                  : "Check a support request"}
            </h1>
            <p className="lede">
              Find out what past work can tell you before you agree to the next
              job.
            </p>
          </header>
          <div className="start-workspace">
            <form
              className="request-panel card"
              aria-label="Describe new work"
              onSubmit={(e) => {
                e.preventDefault();
                void run(text);
              }}
            >
              <div className="section-heading">
                <h2><Icon name="note" className="section-icon request-icon" />What do you need to do?</h2>
              </div>
              <label htmlFor="request" className="input-label">
                Describe the new request
              </label>
              <p className="input-hint" id="request-hint">
                {library.requestHint}
              </p>
              <textarea
                ref={requestInput}
                id="request"
                value={text}
                onChange={(e) => setText(e.target.value)}
                readOnly={loading}
                maxLength={4000}
                aria-describedby="request-hint request-limit"
                placeholder="Paste the client's request: what they need, how much data, and the deadline."
              />
              <div className="request-actions">
                <span className="small muted" id="request-limit">
                  {text.trim().length < 15
                    ? "Type at least 15 characters, or try an example"
                    : "15–4,000 characters"}
                </span>
                <button
                  type="submit"
                  className="btn"
                  disabled={busy || text.trim().length < 15}
                >
                  Compare with past work
                  <Icon name="arrow" />
                </button>
              </div>
              {loading && <LoadingSteps />}
              {error && (
                <div
                  ref={errorRef}
                  className="error"
                  role="alert"
                  tabIndex={-1}
                >
                  <p>{error}</p>
                  <div className="row">
                    <button
                      className="chip"
                      type="button"
                      onClick={() => void run(text)}
                    >
                      Try again
                    </button>
                    <a href={libraryHref("/cases", libraryId)}>Browse cases</a>
                  </div>
                </div>
              )}
            </form>
            <section className="examples" aria-labelledby="examples-title">
              <div className="section-heading">
                <h2 id="examples-title">Try an example</h2>
                <span className="small muted">{samples.length} requests</span>
              </div>
              <div className="sample-list">
                {samples.map((s, i) => (
                  <button
                    key={s.label}
                    className={`sample-row ${i === 0 ? "featured card" : ""}`}
                    disabled={busy}
                    aria-label={s.label}
                    aria-describedby={`sample-desc-${i}`}
                    onClick={() => {
                      setText(s.text);
                      void run(s.text);
                    }}
                  >
                    {i === 0 && (
                      <span className="start-label">
                        <Icon name="compare" />
                        Start here
                      </span>
                    )}
                    <span className="sample-copy">
                      <strong>{s.label}</strong>
                      {s.expectVerdict && !TRICKY_EXAMPLES.has(s.label) && SAMPLE_KIND[s.expectVerdict] && (
                        <span className={`sample-kind ${SAMPLE_KIND[s.expectVerdict].cls}`}>
                          {SAMPLE_KIND[s.expectVerdict].label}
                        </span>
                      )}
                      <span className="sample-description">
                        <span id={`sample-desc-${i}`}>{exampleDescription(libraryId, s.label, i)}</span>
                      </span>
                    </span>
                    <Icon name="arrow" />
                  </button>
                ))}
              </div>
            </section>
          </div>
          <div className="start-footer">
            <Icon name="info" />
            <p>
              Earlier work gives you questions to ask, not a promise. Read the
              source notes before reusing a suggestion.
            </p>
          </div>
        </>
      )}
      {result && b && copy && (
        <div className="results" ref={resultRef}>
          <div className="request-summary">
            <figure className="request-quote">
              <figcaption>
                <Icon name="note" />
                Client request
              </figcaption>
              <blockquote>{text}</blockquote>
            </figure>
            <div className="row">
              <button
                className="chip"
                disabled={busy}
                onClick={() => editRequest()}
              >
                Edit request
              </button>
              <button
                className="chip"
                disabled={busy}
                onClick={() => editRequest(true)}
              >
                New request
              </button>
            </div>
          </div>
          <header className={`decision ${copy.tone}`} data-verdict={verdictKind}>
            <div>
              <span className={`badge ${copy.tone}`}>
                <Icon name={VERDICT_ICON[verdictKind]} />
                {copy.label}
              </span>
              <h1 ref={resultHeading} tabIndex={-1}>
                {copy.title}
              </h1>
              <p className="decision-note">{copy.note}</p>
              {closest && (
                <p className="decision-summary">
                  {result.profile.deadlineDays !== undefined
                    ? `${result.profile.deadlineDays} working days available · `
                    : ""}
                  past case: {closest.actualDays} working days · {confirmations.length} checks
                </p>
              )}
            </div>
            {closest ? (
              <button
                className="btn"
                onClick={() => setOpen({ id: closest.id })}
              >
                Open source notes
                <Icon name="arrow" />
              </button>
            ) : (
              <button
                className="btn"
                disabled={busy}
                onClick={() => editRequest()}
              >
                Clarify the request
                <Icon name="arrow" />
              </button>
            )}
          </header>
          {closest && (
            <>
              <section className="metric-grid" aria-label="Facts to consider">
                {result.profile.deadlineDays !== undefined
                  ? metric(
                      "Days available",
                      result.profile.deadlineDays,
                      "This request",
                      "Working days stated in the request.",
                      "neutral",
                      "request",
                    )
                  : metric(
                      "Past job was planned for",
                      closest.estimateDays,
                      "Past plan",
                      statesDeadline(text)
                        ? "A deadline is stated, but not in working days. Confirm the exact time."
                        : "We have not confirmed your deadline. Please confirm the exact date.",
                    )}
                {metric(
                  "Past case: duration, not an estimate for this request",
                  closest.actualDays,
                  "Recorded",
                  `Working days used by ${caseLabel(closest.id)}.`,
                )}
                {metric(
                  "Checks before you start",
                  confirmations.length,
                  "To confirm",
                  "Questions and next steps to review.",
                  "medium",
                  "checks",
                )}
              </section>
              <DaysChart
                current={result.profile.deadlineDays}
                planned={closest.estimateDays}
                actual={closest.actualDays}
                caseId={closest.id}
              />
              {history && (
                <p className="library-history small">
                  <Icon name="info" />
                  <span>
                    Similar cases that missed the date:{" "}
                    <strong>
                      {history.missed} of {history.total}
                    </strong>{" "}
                    · Same work type in this library, not a forecast. Counted
                    from cases labelled “Late”.
                  </span>
                </p>
              )}
              <div className="review-columns">
                <div>
                  <section
                    className="confirm-section card"
                    aria-labelledby="confirm-title"
                  >
                    <div className="section-heading">
                      <h2 id="confirm-title"><Icon name="plan" className="section-icon" />Confirm before you start</h2>
                      <span className="badge neutral">
                        {confirmations.length} checks
                      </span>
                    </div>
                    {checkGroups()}
                  </section>
                  <section className="confirm-section ai-section card" aria-labelledby="ai-questions-title">
                    <div className="section-heading">
                      <h2 id="ai-questions-title"><Icon name="note" className="section-icon" />AI suggested questions (check the note, then add)</h2>
                      <span className="badge ai-badge">Written by AI</span>
                    </div>
                    {result.suggestedQuestions.length ? (
                      <ul className="cited">
                        {result.suggestedQuestions.map((suggestion) => {
                          const sourceCase = byId.get(suggestion.noteId.split("#")[0]);
                          const note = sourceCase?.timeline.find((entry) => entry.id === suggestion.noteId);
                          return note ? (
                            <li key={`${suggestion.noteId}-${suggestion.question}`}>
                              <p className="ai-question">{suggestion.question}</p>
                              <blockquote className="source-quote">
                                <p className="small source-meta">Copied from {caseLabel(sourceCase!.id)} · {niceDate(note.date)} · {note.author}</p>
                                <p>{note.text}</p>
                              </blockquote>
                              <div className="source-links">
                                {sourceButton(note.id)}
                                <button
                                  type="button"
                                  className="chip add-reply"
                                  disabled={addedQuestions.includes(suggestion.question)}
                                  onClick={() => setAddedQuestions((list) => list.includes(suggestion.question) ? list : [...list, suggestion.question])}
                                >
                                  {addedQuestions.includes(suggestion.question) ? "Added to reply" : "Add to reply"}
                                </button>
                              </div>
                            </li>
                          ) : null;
                        })}
                      </ul>
                    ) : <p className="small muted">No AI question suggestions are available.</p>}
                  </section>
                  <ClientReply key={text} text={draftReply(result, closest, text)} added={addedQuestions} />
                </div>
                <aside className="similarity-section card">
                  <h2><Icon name="compare" className="section-icon" />Why this case looks similar</h2>
                  <p className="small muted">
                    {caseLabel(closest.id)} · {closest.title}
                  </p>
                  {result.matches[0]?.matchedOn.length ? (
                    <ul className="reason-list">
                      {result.matches[0].matchedOn.map((r, i) => (
                        <li key={i}>{matchReason(r)}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="small muted">
                      No specific shared details were recorded. Review the
                      source notes.
                    </p>
                  )}
                  <OutcomeBadge c={closest} />
                  <section className="people-block">
                    <h3><Icon name="people" className="section-icon" />People who worked on it</h3>
                    <ul>
                      {people.map((p) => (
                        <li key={p.name}>
                          <span className="avatar" aria-hidden="true">
                            {p.name
                              .split(" ")
                              .map((n) => n[0])
                              .join("")}
                          </span>
                          <div>
                            <PersonName p={p} />
                            <span className="small muted">
                              {p.role}
                              {p.name === closest.owner.name
                                ? " · Case owner"
                                : ""}
                            </span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </section>
                  <ReuseDocuments items={b.reuse} sourceButton={sourceButton} />
                </aside>
              </div>
              <section className="case-tabs" aria-label="Explore the past work">
                <div
                  className="tabs-list"
                  role="tablist"
                  aria-label="Past case details"
                >
                  {TABS.map((t, i) => (
                    <button
                      key={t}
                      id={`tab-${i}`}
                      role="tab"
                      aria-selected={tab === t}
                      aria-controls="case-tab-panel"
                      tabIndex={tab === t ? 0 : -1}
                      onClick={() => setTab(t)}
                      onKeyDown={(e) => {
                        let next = i;
                        if (e.key === "ArrowRight")
                          next = (i + 1) % TABS.length;
                        else if (e.key === "ArrowLeft")
                          next = (i + TABS.length - 1) % TABS.length;
                        else if (e.key === "Home") next = 0;
                        else if (e.key === "End") next = TABS.length - 1;
                        else return;
                        e.preventDefault();
                        setTab(TABS[next]);
                        document.getElementById(`tab-${next}`)?.focus();
                      }}
                    >
                      {t}
                      {t === "Other similar cases" && (
                        <span className="tab-count">{otherMatches.length}</span>
                      )}
                    </button>
                  ))}
                </div>
                <div className="mobile-tabs">
                  <label htmlFor="case-details">Past case details</label>
                  <select
                    id="case-details"
                    value={tab}
                    onChange={(e) => setTab(e.target.value as Tab)}
                  >
                    {TABS.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </div>
                <div
                  className="tab-panel card"
                  id="case-tab-panel"
                  role="tabpanel"
                  aria-labelledby={`tab-${TABS.indexOf(tab)}`}
                  tabIndex={0}
                >
                  {tab === "Timeline" && (
                    <CaseHistory
                      c={closest}
                      result={result}
                      onOpen={(highlight) =>
                        setOpen({ id: closest.id, highlight })
                      }
                    />
                  )}
                  {tab === "Last time vs this time" && (
                    <>
                      <h2>Last time vs this time</h2>
                      {diffs.length ? (
                        <table className="comparison-table responsive-table">
                          <caption>
                            Checks to review before making a promise. Concern
                            levels are not predictions.
                          </caption>
                          <thead>
                            <tr>
                              {[
                                "Topic",
                                "Last time",
                                "This time",
                                "What to do",
                                "Source",
                              ].map((l) => (
                                <th scope="col" key={l}>
                                  {l}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {diffs.map((d, i) => (
                              <tr key={i}>
                                <th scope="row" data-label="Topic">
                                  {TOPIC_WORDS[d.dimension] ?? d.dimension}
                                  <span className={`badge ${d.risk}`}>
                                    {d.risk} concern
                                  </span>
                                </th>
                                <td data-label="Last time">{d.before}</td>
                                <td data-label="This time">{d.now}</td>
                                <td data-label="What to do">{d.note}</td>
                                <td data-label="Source">
                                  {(d.cites?.length ? d.cites : [closest.id]).map(sourceButton)}
                                  <span className="source-kind">
                                    Rule comparison
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      ) : (
                        <p>
                          No specific differences recorded. Check the source
                          notes.
                        </p>
                      )}
                    </>
                  )}
                  {tab === "Lessons" && (
                    <>
                      <h2>Lessons from the notes</h2>
                      {b.lessons.length ? (
                        citedList(
                          b.lessons.map((l) => ({
                            ...l,
                            attribution: [
                              `From ${caseLabel(l.from)}${l.personLeft ? ", who has left the team" : ""}.`,
                            ],
                          })),
                        )
                      ) : (
                        <p>No lessons recorded.</p>
                      )}
                      <h3>How it went</h3>
                      {b.howItWent.length ? (
                        citedList(b.howItWent)
                      ) : (
                        <p>No account recorded.</p>
                      )}
                    </>
                  )}
                  {tab === "Other similar cases" && (
                    <>
                      <h2>Other similar cases</h2>
                      {otherMatches.length ? (
                        <div className="case-list">
                          {otherMatches.map((m) => {
                            const c = byId.get(m.caseId);
                            return c ? (
                              <article className="matched-row" key={c.id}>
                                <p className="small muted">
                                  {caseLabel(c.id)} · {c.type}
                                </p>
                                <h3>
                                  <button
                                    className="text-link"
                                    onClick={() => setOpen({ id: c.id })}
                                  >
                                    {c.title}
                                  </button>
                                </h3>
                                <p className="small">
                                  Owner: <PersonName p={c.owner} />
                                </p>
                                <WorkDays
                                  deadline={c.attributes.deadlineDays}
                                  planned={c.estimateDays}
                                  actual={c.actualDays}
                                />
                                <OutcomeBadge c={c} />
                                {feedbackControls(c.id)}
                              </article>
                            ) : null;
                          })}
                        </div>
                      ) : (
                        <p>No other similar case shown for this request.</p>
                      )}
                    </>
                  )}
                </div>
              </section>
              <section
                className="feedback-section card"
                aria-label="Feedback on closest case"
              >
                {feedbackControls(closest.id)}
                <p className="small muted">
                  Feedback may adjust later suggestions. The demo stores it in
                  server memory, so it is lost on restart.
                </p>
              </section>
            </>
          )}
          {!hasCase && (
            <>
              <section className="clarify-section card">
                <h2>Questions to clarify</h2>
                {citedList(confirmations)}
                <p className="small muted">
                  “No similar case” means none found in this library.
                </p>
              </section>
              <ClientReply key={text} text={draftReply(result, undefined, text)} />
            </>
          )}
          <DetailSection
            title="Technical details"
            icon="info"
            className="technical"
          >
            <p>
              History and lessons are copied from the closest case notes.
              Differences use fixed rules. Read the notes to check whether they apply.
            </p>
            <p>
              Model: {result.model}.{" "}
              {result.cached
                ? "Request profile and search vector served from cache. Comparison rebuilt."
                : `Processing time: ${(Object.values(result.timingsMs).reduce((a, n) => a + n, 0) / 1000).toFixed(1)} seconds.`}
            </p>
            <p>{closest ? "Facts from the past case notes: " : "Library search: "}{b.headline}</p>
            {closest && (
              <div className="source-links">{sourceButton(closest.id)}</div>
            )}
            {result.matches.map((m) => (
              <div key={m.caseId} className="technical-match">
                <b>{caseLabel(m.caseId)}</b>, score {pct(m.score)}
                <p className="small muted">
                  Meaning {pct(m.signals.semantic)} · Words{" "}
                  {pct(m.signals.keyword)} · Facts {pct(m.signals.attributes)} ·
                  Feedback {pct(m.signals.feedback)}
                </p>
                <p className="small muted">{m.matchedOn.join("; ")}</p>
              </div>
            ))}
          </DetailSection>
        </div>
      )}
      {open && byId.get(open.id) && (
        <CaseDrawer
          c={byId.get(open.id)!}
          highlight={open.highlight}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}
