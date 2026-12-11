"use client";

import { caseLabel } from "@/lib/labels.ts";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { AnalyzeResult, PastCase } from "@/lib/types.ts";
import { Icon, niceDate } from "./ui.tsx";
import { RequestLoader } from "./Interactions.tsx";
import { addToReply } from "./presentation.ts";

export function ClientReply({ text, added = [] }: { text: string; added?: string[] }) {
  const field = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState(text);
  const inserted = useRef(new Set<string>());
  useEffect(() => {
    const fresh = added.filter((q) => !inserted.current.has(q));
    if (!fresh.length) return;
    fresh.forEach((q) => inserted.current.add(q));
    setDraft((d) => fresh.reduce(addToReply, d));
    setStatus("Question added to the draft");
  }, [added]);
  const [status, setStatus] = useState("");
  async function copy() {
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(draft);
      setStatus("Copied");
    } catch {
      field.current?.focus();
      field.current?.select();
      setStatus("Select and copy the draft manually.");
    }
  }
  return (
    <section className="client-reply card" aria-labelledby="reply-title">
      <div className="section-heading">
        <h2 id="reply-title"><Icon name="note" className="section-icon" />Draft reply to the client</h2>
        <button className="chip" onClick={() => void copy()}>Copy</button>
      </div>
      <p className="small muted">Draft only. You can edit it here, then copy it.</p>
      <textarea
        ref={field}
        aria-label="Draft reply to the client"
        value={draft}
        onChange={(e) => { setDraft(e.target.value); setStatus(""); }}
        rows={12}
      />
      <p className="small muted" role="status">{status}</p>
    </section>
  );
}

export function DaysChart({
  current,
  planned,
  actual,
  caseId,
}: {
  current?: number;
  planned: number;
  actual: number;
  caseId: string;
}) {
  const rows = [
    ...(current !== undefined
      ? [
          {
            label: "This request · days available",
            value: current,
            kind: "current",
          },
        ]
      : []),
    { label: `${caseLabel(caseId)} · actual time taken`, value: actual, kind: "actual" },
    {
      label: `${caseLabel(caseId)} · originally planned`,
      value: planned,
      kind: "planned",
    },
  ];
  const max = Math.max(1, ...rows.map((r) => r.value));
  const short =
    current !== undefined && current < actual ? actual - current : 0;
  return (
    <figure
      className="days-chart card"
      aria-label="Comparison of working days, all bars start at zero"
    >
      <figcaption>
        <div>
          <h2>Past case: planned and actual working days</h2>
          <p className="small muted">Working days · all bars start at zero</p>
        </div>
        {short > 0 && (
          <span className="badge medium">{short} fewer days available</span>
        )}
      </figcaption>
      <div className="chart-plot">
        {rows.map((r) => (
          <div className="chart-row" key={r.kind}>
            <div className="chart-label">
              <span>{r.label}</span>
              <strong className="chart-value">
                {r.value}
                <span className="sr-only"> working {r.value === 1 ? "day" : "days"}</span>
              </strong>
            </div>
            <div className={`chart-track track-${r.kind}`}>
              <span
                className={`chart-bar ${r.kind}`}
                style={{ width: `${(r.value / max) * 100}%` } as CSSProperties}
              />
              {r.kind === "current" && short > 0 && (
                <span
                  className="chart-gap"
                  style={{
                    left: `${(current! / max) * 100}%`,
                    width: `${(short / max) * 100}%`,
                  }}
                  aria-hidden="true"
                />
              )}
            </div>
          </div>
        ))}
        <div className="chart-axis">
          <span>0</span>
          <span>{max} working {max === 1 ? "day" : "days"}</span>
        </div>
      </div>
      {short > 0 && (
        <p className="chart-gap-note small">
          <span aria-hidden="true" />
          Hatched area: {short} fewer days than the past job used. Past timing
          is not an estimate.
        </p>
      )}
    </figure>
  );
}

export function CaseHistory({
  c,
  result,
  onOpen,
}: {
  c: PastCase;
  result: AnalyzeResult;
  onOpen: (highlight?: string) => void;
}) {
  const notable = new Set([
    ...result.briefing.howItWent.flatMap((r) => r.cites),
    ...result.briefing.plan.flatMap((r) => r.cites),
    ...result.briefing.differences.flatMap((r) => r.cites ?? []),
  ]);
  return (
    <section className="history-section" aria-label="Past case timeline">
      <div className="section-heading">
        <div>
          <h2>{c.title}</h2>
          <p className="small muted">
            {caseLabel(c.id)} · {niceDate(c.opened)} – {niceDate(c.closed)}
          </p>
        </div>
        <button className="chip" onClick={() => onOpen()}>
          View source notes
        </button>
      </div>
      <ol className="evidence-timeline">
        {c.timeline.map((e) => (
          <li
            key={e.id}
            className={`timeline-entry ${notable.has(e.id) ? "notable" : ""}`}
          >
            <time dateTime={e.date}>{niceDate(e.date)}</time>
            <button
              className="timeline-note"
              onClick={() => onOpen(e.id)}
              aria-label={`Open ${e.source} note, ${niceDate(e.date)}, ${e.author}`}
            >
              <strong>
                {e.text.match(/^.*?[.!?](?:\s|$)/)?.[0]?.trim() || e.text}
              </strong>
              <span className="small muted">
                {e.author} · {e.source} <Icon name="arrow" />
              </span>
              {notable.has(e.id) && (
                <span className="small muted">
                  Referenced in this comparison
                </span>
              )}
            </button>
          </li>
        ))}
      </ol>
      <p className="small muted">
        Each milestone shows the opening sentence. Open the source to read the
        full note.
      </p>
    </section>
  );
}

export function ReuseDocuments({
  items,
  sourceButton,
}: {
  items: AnalyzeResult["briefing"]["reuse"];
  sourceButton: (id: string) => ReactNode;
}) {
  return (
    <section className="reuse-section">
      <h3><Icon name="reuse" className="section-icon" />Work to review for reuse</h3>
      <p className="small muted">
        Descriptions from the notes. Files are not attached.
      </p>
      {items.length ? (
        <ul className="reuse-list">
          {items.map((r) => (
            <li key={`${r.fromCase}-${r.artifact}`}>
              <Icon name="note" />
              <div>
                <strong>{r.artifact}</strong>
                <p className="small muted">{r.why}</p>
                <div className="source-links">{sourceButton(r.fromCase)}</div>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="small muted">No reusable item suggested.</p>
      )}
    </section>
  );
}

export function LoadingSteps() {
  return (
    <div className="progress">
      <div className="row">
        <Icon name="search" />
        <strong>Finding and comparing past work…</strong>
      </div>
      <p className="small muted">
        Keep this page open. This can take about 20 seconds.
      </p>
      <RequestLoader />
    </div>
  );
}
