"use client";

import { useMemo, useState } from "react";
import CaseDrawer, { OutcomeBadge, PersonName } from "../CaseDrawer.tsx";
import { DemoLabel, Icon, WorkDays, niceDate } from "../ui.tsx";
import type { PastCase } from "@/lib/types.ts";

export default function CaseLibrary({ cases }: { cases: PastCase[] }) {
  const [type, setType] = useState("All");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<PastCase | null>(null);
  const types = ["All", ...new Set(cases.map((c) => c.type))];
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return cases
      .filter((c) => type === "All" || c.type === type)
      .filter((c) => !needle || JSON.stringify(c).toLowerCase().includes(needle))
      .sort((a, b) => b.opened.localeCompare(a.opened));
  }, [cases, type, q]);

  return (
    <>
      <header className="page-heading">
        <p className="eyebrow">Kestrel Forms / The case notes</p>
        <h1>Case Library</h1>
        <p className="lede">
          Eight made-up form builds, document changes, QA checks and support cases. Open one to see what happened.
        </p>
        <DemoLabel />
      </header>
      <section className="panel library-toolbar" aria-label="Filter cases">
        <div className="library-search">
          <label className="filter-label" htmlFor="case-search">
            Find a case
          </label>
          <input
            id="case-search"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Try trust, signing or a booklet version…"
          />
        </div>
        <div>
          <span className="filter-label" id="type-label">
            Type of work
          </span>
          <div className="filter-types" role="group" aria-labelledby="type-label">
            {types.map((t) => (
              <button key={t} className="chip" aria-pressed={type === t} onClick={() => setType(t)}>
                {t}
              </button>
            ))}
          </div>
        </div>
      </section>
      <p className="library-count" role="status" aria-live="polite">
        {shown.length} of {cases.length} cases
      </p>
      {shown.length ? (
        <div className="library-grid">
          {shown.map((c) => (
            <article className="case-card library-card" key={c.id}>
              <div className="case-card-header">
                <span className="small muted">
                  {c.id} · {c.type}
                </span>
                <OutcomeBadge c={c} />
              </div>
              <h2 className="case-card-title">
                <button className="text-link" onClick={() => setOpen(c)}>
                  {c.title}
                </button>
              </h2>
              <p>{c.client.name}</p>
              <div className="case-bottom">
                <div>
                  <p className="case-card-meta">
                    Owner: <PersonName p={c.owner} />
                  </p>
                  <p className="case-card-meta">Opened {niceDate(c.opened)}</p>
                </div>
                <WorkDays planned={c.estimateDays} actual={c.actualDays} />
              </div>
            </article>
          ))}
        </div>
      ) : (
        <section className="panel empty-state">
          <h2>No cases match these filters</h2>
          <p>Try a shorter word or show all types of work.</p>
          <button
            className="chip"
            onClick={() => {
              setType("All");
              setQ("");
            }}
          >
            <Icon name="reuse" />
            Clear filters
          </button>
        </section>
      )}
      {open && <CaseDrawer c={open} onClose={() => setOpen(null)} />}
    </>
  );
}
