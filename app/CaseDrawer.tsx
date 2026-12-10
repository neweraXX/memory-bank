"use client";

import { caseLabel } from "@/lib/labels.ts";
import { useEffect, useRef, type KeyboardEvent } from "react";
import { Icon, WorkDays, niceDate } from "./ui.tsx";
import type { PastCase } from "@/lib/types.ts";

export function OutcomeBadge({ c }: { c: PastCase }) {
  const cls =
    c.outcome === "On time" ? "low" : c.outcome === "Late" ? "medium" : "high";
  // Say what the label measures: a job can take more days than planned and still meet its date.
  const label =
    c.outcome === "On time"
      ? "Met the date"
      : c.outcome === "Late"
        ? "Missed the date"
        : c.outcome;
  return (
    <span className={`badge ${cls}`}>
      <Icon name={c.outcome === "On time" ? "check" : "info"} />
      {label}
    </span>
  );
}

export function PersonName({ p }: { p: PastCase["owner"] }) {
  return (
    <>
      {p.name}
      {p.status === "left" && (
        <span className="person-left"> (left the team)</span>
      )}
    </>
  );
}

export default function CaseDrawer({
  c,
  highlight,
  onClose,
}: {
  c: PastCase;
  highlight?: string;
  onClose: () => void;
}) {
  const hlRef = useRef<HTMLLIElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    const opener =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const previousOverflow = document.body.style.overflow;
    dialog?.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      dialog?.close();
      document.body.style.overflow = previousOverflow;
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [c.id]);

  useEffect(() => {
    hlRef.current?.scrollIntoView({ block: "center", behavior: "auto" });
  }, [highlight]);

  function keepFocusInDrawer(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key !== "Tab") return;
    const controls = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>(
        'button:not(:disabled), a[href], input:not(:disabled), textarea:not(:disabled), select:not(:disabled), summary, [tabindex]:not([tabindex="-1"])',
      ),
    ).filter((element) => element.getClientRects().length > 0);
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (!first) {
      event.preventDefault();
      return;
    }
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus({ preventScroll: true });
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus({ preventScroll: true });
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="drawer"
      aria-labelledby="case-title"
      onKeyDown={keepFocusInDrawer}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="row spread drawer-header">
        <span className="small muted">{caseLabel(c.id)} · notes</span>
        <button className="chip" onClick={onClose}>
          <span>Close</span>
          <Icon name="close" />
        </button>
      </div>
      <div className="drawer-content">
        <h2 id="case-title">{c.title}</h2>
        <p className="small muted">{c.type}</p>
        <p className="lede">
          Fictional case. Check the notes before reusing a suggestion.
        </p>
        <div className="row" style={{ marginTop: 24 }}>
          <OutcomeBadge c={c} />
          <span className="small muted">
            {niceDate(c.opened)} to {niceDate(c.closed)}
          </span>
        </div>
        <dl className="case-facts">
          <div>
            <dt>Client</dt>
            <dd>{c.client.name}</dd>
          </div>
          <div>
            <dt>Owner</dt>
            <dd>
              <PersonName p={c.owner} />
            </dd>
          </div>
          {c.team.length > 0 && (
            <div>
              <dt>Also worked on it</dt>
              <dd>
                {c.team.map((p, i) => (
                  <span key={p.name}>
                    {i > 0 && ", "}
                    <PersonName p={p} />
                  </span>
                ))}
              </dd>
            </div>
          )}
          {c.attributes.volume && (
            <div>
              <dt>Scope</dt>
              <dd>
                {c.attributes.volume.toLocaleString("en-US")}{" "}
                {c.attributes.volumeUnit}
              </dd>
            </div>
          )}
          {c.attributes.languages && (
            <div>
              <dt>Languages</dt>
              <dd>{c.attributes.languages.join(", ")}</dd>
            </div>
          )}
          {c.attributes.systems.length > 0 && (
            <div>
              <dt>Named tools</dt>
              <dd>{c.attributes.systems.join(", ")}</dd>
            </div>
          )}
          {c.attributes.region && (
            <div>
              <dt>Region</dt>
              <dd>{c.attributes.region}</dd>
            </div>
          )}
        </dl>
        <WorkDays
          deadline={c.attributes.deadlineDays}
          planned={c.estimateDays}
          actual={c.actualDays}
        />
        <section>
          <h3>The request</h3>
          <p>“{c.request}”</p>
        </section>
        <section>
          <h3>What happened</h3>
          <ol className="timeline">
            {c.timeline.map((e) => (
              <li
                key={e.id}
                id={e.id}
                ref={e.id === highlight ? hlRef : undefined}
                className={e.id === highlight ? "hl" : ""}
              >
                {e.id === highlight && (
                  <span className="source-selected">Selected source</span>
                )}
                <div className="meta">
                  <Icon name="note" />
                  <span>
                    {e.source}, {niceDate(e.date)}
                  </span>
                  <span>{e.author}</span>
                </div>
                <p>{e.text}</p>
              </li>
            ))}
          </ol>
        </section>
        <section>
          <h3>How it ended</h3>
          <p>{c.resolution}</p>
        </section>
        {c.lessons.length > 0 && (
          <section>
            <h3>Lessons saved</h3>
            <ul className="cited">
              {c.lessons.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          </section>
        )}
        {c.artifacts.length > 0 && (
          <section>
            <h3>Work to review for reuse</h3>
            <p className="small muted">
              Descriptions from case notes. Files are not attached to this demo.
            </p>
            <ul className="cited" style={{ marginTop: 16 }}>
              {c.artifacts.map((a) => (
                <li key={a.name}>
                  <h4>{a.name}</h4>
                  <p>{a.summary}</p>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </dialog>
  );
}
