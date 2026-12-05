"use client";

import { useMemo, useState } from "react";
import CaseDrawer, { OutcomeBadge, PersonName } from "../CaseDrawer.tsx";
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

  const left = cases.filter((c) => c.owner.status === "left").length;
  const late = cases.filter((c) => c.outcome !== "On time").length;

  return (
    <>
      <h1>Case library</h1>
      <p className="lede">
        {cases.length} made-up cases from Kestrel Forms: building investor forms from subscription booklets, checking
        paths, updating documents and helping blocked investors. Open a case to read what happened.
      </p>
      <p className="demo-label">Made-up demo data. It does not describe any real company&apos;s process.</p>
      <p className="small muted">
        {left} cases have an owner who has left. {late} cases were late or escalated. Each case records its own outcome.
      </p>
      <section className="panel stack">
        <div className="row">
          {types.map((t) => (
            <button
              key={t}
              className="chip"
              style={t === type ? { borderColor: "var(--accent)" } : {}}
              onClick={() => setType(t)}
            >
              {t}
            </button>
          ))}
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Filter by any word…"
            aria-label="Filter"
            className="chip"
            style={{ minWidth: 200 }}
          />
        </div>
        <div className="table-wrap">
          <table className="library">
            <thead>
              <tr>
                <th>Case</th>
                <th>Client</th>
                <th>Owner</th>
                <th>Working days: planned → used</th>
                <th>Outcome</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((c) => (
                <tr key={c.id}>
                  <td>
                    <a href={`#${c.id}`} onClick={(e) => (e.preventDefault(), setOpen(c))}>
                      {c.title}
                    </a>
                    <div className="small muted">
                      <span className="mono">{c.id}</span> · {c.type} · {c.opened}
                    </div>
                  </td>
                  <td>{c.client.name}</td>
                  <td>
                    <PersonName p={c.owner} />
                  </td>
                  <td>
                    {c.estimateDays}d → {c.actualDays}d
                  </td>
                  <td>
                    <OutcomeBadge c={c} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="library-cards">
            {shown.map((c) => (
              <div key={c.id} className="lib-card">
                <a href={`#${c.id}`} onClick={(e) => (e.preventDefault(), setOpen(c))}>
                  {c.title}
                </a>
                <div className="row small muted">
                  <span className="mono">{c.id}</span>
                  <span>{c.type}</span>
                  <OutcomeBadge c={c} />
                </div>
                <div className="small" style={{ marginTop: 4 }}>
                  <PersonName p={c.owner} /> · {c.estimateDays}d → {c.actualDays}d
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
      {open && <CaseDrawer c={open} onClose={() => setOpen(null)} />}
    </>
  );
}
