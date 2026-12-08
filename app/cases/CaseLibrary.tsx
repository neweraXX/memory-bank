"use client";

import { caseLabel } from "@/lib/labels.ts";
import { useMemo, useState } from "react";
import CaseDrawer, { OutcomeBadge, PersonName } from "../CaseDrawer.tsx";
import { Icon, niceDate } from "../ui.tsx";
import type { PastCase } from "@/lib/types.ts";
import { LIBRARIES, libraryHref, type LibraryId } from "@/lib/libraries.ts";

const PAGE_SIZE = 12;
export default function CaseLibrary({
  cases,
  libraryId,
}: {
  cases: PastCase[];
  libraryId: LibraryId;
}) {
  const library = LIBRARIES[libraryId];
  const [type, setType] = useState("All");
  const [outcome, setOutcome] = useState("All");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<PastCase | null>(null);
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return cases
      .filter((c) => type === "All" || c.type === type)
      .filter((c) => outcome === "All" || c.outcome === outcome)
      .filter(
        (c) => !needle || JSON.stringify(c).toLowerCase().includes(needle),
      )
      .sort((a, b) => b.opened.localeCompare(a.opened));
  }, [cases, type, outcome, q]);
  const totalPages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const rows = shown.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );
  function clear() {
    setType("All");
    setOutcome("All");
    setQ("");
    setPage(1);
  }
  return (
    <>
      <header className="page-heading heading-with-action">
        <div>
          <p className="eyebrow">{library.name}</p>
          <h1>Case library</h1>
          <p className="lede">
            {cases.length} past cases. Find the work, read the notes, check what
            carries over.
          </p>
        </div>
        <a className="btn" href={libraryHref("/", libraryId)}>
          New request
          <Icon name="arrow" />
        </a>
      </header>
      <section className="library-toolbar" aria-label="Filter cases">
        <div className="library-search">
          <label htmlFor="case-search">Find a case</label>
          <input
            id="case-search"
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Search titles, people or case notes"
          />
        </div>
        <div>
          <label htmlFor="work-type">Type of work</label>
          <select
            id="work-type"
            value={type}
            onChange={(e) => {
              setType(e.target.value);
              setPage(1);
            }}
          >
            {["All", ...library.workTypes].map((t) => (
              <option key={t} value={t}>
                {t === "All" ? "All work types" : t}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="outcome">Outcome</label>
          <select
            id="outcome"
            value={outcome}
            onChange={(e) => {
              setOutcome(e.target.value);
              setPage(1);
            }}
          >
            {["All", "On time", "Late", "Escalated", "Cancelled"].map((o) => (
              <option key={o} value={o}>
                {o === "All" ? "All outcomes" : o}
              </option>
            ))}
          </select>
        </div>
        {(q || type !== "All" || outcome !== "All") && (
          <button className="chip" onClick={clear}>
            Clear filters
          </button>
        )}
      </section>
      <p className="library-count small muted" role="status" aria-live="polite">
        {shown.length} of {cases.length} cases
        {shown.length > PAGE_SIZE
          ? ` · Showing ${(currentPage - 1) * PAGE_SIZE + 1}–${Math.min(currentPage * PAGE_SIZE, shown.length)}`
          : ""}
      </p>
      {shown.length ? (
        <div className="table-frame">
          <table className="library-table responsive-table">
            <caption>
              Past work in {library.name}. Timing is in working days; outcome
              records whether the due date was met.
            </caption>
            <thead>
              <tr>
                {["Case", "Work type", "Owner", "Working days", "Outcome"].map(
                  (label) => (
                    <th scope="col" key={label}>
                      {label}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id} className="library-row">
                  <th scope="row" data-label="Case">
                    <button className="text-link" onClick={() => setOpen(c)}>
                      {c.title}
                    </button>
                    <span className="case-reference">
                      {caseLabel(c.id)} · {c.client.name} · {niceDate(c.opened)}
                    </span>
                  </th>
                  <td data-label="Work type">{c.type}</td>
                  <td data-label="Owner">
                    <PersonName p={c.owner} />
                  </td>
                  <td data-label="Working days">
                    <span className="table-days">
                      <b>{c.actualDays}</b> actual
                      <span className="small muted">
                        {c.estimateDays} planned
                      </span>
                    </span>
                  </td>
                  <td data-label="Outcome">
                    <OutcomeBadge c={c} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <section className="empty-state card">
          <Icon name="search" />
          <h2>No cases match these filters</h2>
          <p>Try a shorter word or show all types of work and outcomes.</p>
          <button className="chip" onClick={clear}>
            Clear filters
          </button>
        </section>
      )}
      {shown.length > PAGE_SIZE && (
        <nav className="pagination" aria-label="Case pages">
          <span className="small muted" role="status">
            Page {currentPage} of {totalPages}
          </span>
          <button
            className="chip"
            disabled={currentPage === 1}
            onClick={() => setPage(currentPage - 1)}
          >
            Previous
          </button>
          <button
            className="chip"
            disabled={currentPage === totalPages}
            onClick={() => setPage(currentPage + 1)}
          >
            Next
          </button>
        </nav>
      )}
      {open && <CaseDrawer c={open} onClose={() => setOpen(null)} />}
    </>
  );
}
