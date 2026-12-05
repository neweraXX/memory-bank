"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import {
  isLibraryId,
  libraryHref,
  LIBRARIES,
  LIBRARY_IDS,
} from "@/lib/libraries.ts";
import { Icon, type IconName } from "./ui.tsx";

const TEAM_NOTES = {
  forms: "Forms & investor journeys",
  it: "Migrations & integrations",
  support: "Incidents & safe L1 checks",
};
const TEAM_ICONS: Record<string, IconName> = {
  forms: "note",
  it: "compare",
  support: "people",
};
const PAGES = [
  { href: "/", label: "New request", icon: "note" },
  { href: "/cases", label: "Case library", icon: "case" },
  { href: "/about", label: "How it works", icon: "info" },
] as const;

export default function Navigation({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const value = useSearchParams().get("library");
  const libraryId = isLibraryId(value) ? value : "forms";
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    dialog.current?.showModal();
    document.body.style.overflow = "hidden";
    const media = window.matchMedia("(min-width: 901px)");
    const closeOnDesktop = () => {
      if (media.matches) setOpen(false);
    };
    media.addEventListener("change", closeOnDesktop);
    return () => {
      media.removeEventListener("change", closeOnDesktop);
      dialog.current?.close();
      document.body.style.overflow = previousOverflow;
      trigger.current?.focus({ preventScroll: true });
    };
  }, [open]);

  const sidebar = (
    <>
      <a className="brand" href={libraryHref("/", libraryId)}>
        <span className="brand-mark">
          <Icon name="note" />
        </span>
        Memory Bank
      </a>
      <div className="team-picker">
        <p className="eyebrow">Team</p>
        <nav aria-label="Choose team">
          {LIBRARY_IDS.map((id) => (
            <a
              key={id}
              className={`team-link ${id === libraryId ? "selected" : ""}`}
              href={libraryHref(pathname, id)}
              aria-current={id === libraryId ? "true" : undefined}
            >
              <span className="team-icon">
                <Icon name={TEAM_ICONS[id]} />
              </span>
              <span>
                <strong>{LIBRARIES[id].name}</strong>
                <small>{TEAM_NOTES[id]}</small>
              </span>
              {id === libraryId && (
                <span className="selected-dot" aria-hidden="true" />
              )}
            </a>
          ))}
        </nav>
      </div>
      <nav className="page-nav" aria-label="Main navigation">
        {PAGES.map((p) => (
          <a
            key={p.href}
            href={libraryHref(p.href, libraryId)}
            aria-current={pathname === p.href ? "page" : undefined}
          >
            <Icon name={p.icon} />
            {p.label}
          </a>
        ))}
      </nav>
      <div className="sidebar-footer">
        <Icon name="info" />
        <div>
          <strong>Fictional demo data</strong>
          <p>
            Made-up teams, people and cases. Use this to explore the workflow.
          </p>
        </div>
      </div>
    </>
  );

  return (
    <div className="app-shell">
      <aside className="sidebar">{sidebar}</aside>
      {open && (
        <dialog
          ref={dialog}
          className="mobile-sidebar"
          aria-label="Team and navigation"
          onCancel={(e) => {
            e.preventDefault();
            setOpen(false);
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
          onKeyDown={(e) => {
            if (e.key !== "Tab") return;
            const controls = Array.from(
              e.currentTarget.querySelectorAll<HTMLElement>(
                "button:not(:disabled), a[href]",
              ),
            ).filter((el) => el.getClientRects().length);
            const first = controls[0],
              last = controls[controls.length - 1];
            if (e.shiftKey && document.activeElement === first) {
              e.preventDefault();
              last?.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
              e.preventDefault();
              first?.focus();
            }
          }}
        >
          <button
            className="chip sidebar-close"
            onClick={() => setOpen(false)}
            autoFocus
          >
            <Icon name="close" />
            Close menu
          </button>
          {sidebar}
        </dialog>
      )}
      <div className="workspace">
        <header className="workspace-header">
          <button
            ref={trigger}
            className="menu-button chip"
            onClick={() => setOpen(true)}
            aria-label="Open navigation"
            aria-expanded={open}
          >
            <Icon name="menu" />
          </button>
          <span className="header-page">
            {PAGES.find((p) => p.href === pathname)?.label || "Memory Bank"}
          </span>
          <span className="header-team">{LIBRARIES[libraryId].name}</span>
        </header>
        <main id="main-content" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}
