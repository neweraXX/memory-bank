import type { ReactNode } from "react";

export type IconName =
  | "search"
  | "case"
  | "reuse"
  | "check"
  | "compare"
  | "note"
  | "plan"
  | "people"
  | "info"
  | "arrow"
  | "close";

export function Icon({ name, className = "" }: { name: IconName; className?: string }) {
  const paths: Record<IconName, ReactNode> = {
    search: (
      <>
        <circle cx="10.5" cy="10.5" r="6.5" />
        <path d="m16 16 4.5 4.5" />
      </>
    ),
    case: (
      <>
        <path d="M8 5V3h8v2M3 7h18v13H3zM3 12h18M10 12v3h4v-3" />
      </>
    ),
    reuse: (
      <>
        <path d="M4 10a8 8 0 0 1 13-5l3 3M20 3v5h-5M20 14a8 8 0 0 1-13 5l-3-3M4 21v-5h5" />
      </>
    ),
    check: (
      <>
        <path d="m6 12 4 4 8-9" />
        <circle cx="12" cy="12" r="10" />
      </>
    ),
    compare: (
      <>
        <path d="M8 3v18M16 3v18M3 7h10M11 17h10M3 12h5M16 12h5" />
      </>
    ),
    note: (
      <>
        <path d="M5 3h11l4 4v14H5zM15 3v5h5M9 12h7M9 16h7" />
      </>
    ),
    plan: (
      <>
        <path d="m3 6 1 1 2-3M9 6h12M3 12l1 1 2-3M9 12h12M3 18l1 1 2-3M9 18h12" />
      </>
    ),
    people: (
      <>
        <circle cx="9" cy="8" r="3" />
        <path d="M3 21v-3a6 6 0 0 1 12 0v3M16 5a3 3 0 0 1 0 6M18 15a5 5 0 0 1 3 5" />
      </>
    ),
    info: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v6M12 7v.1" />
      </>
    ),
    arrow: <path d="M4 12h16m-6-6 6 6-6 6" />,
    close: <path d="m6 6 12 12M6 18 18 6" />,
  };
  return (
    <svg
      className={`icon ${className}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {paths[name]}
    </svg>
  );
}

export function DemoLabel() {
  return (
    <p className="demo-label">
      <Icon name="info" />
      <span>Made-up demo data. It does not describe any real company&apos;s process.</span>
    </p>
  );
}

export function DetailSection({
  title,
  icon,
  children,
  open = false,
  className = "",
  count,
  level = 3,
}: {
  title: string;
  icon: IconName;
  children: ReactNode;
  open?: boolean;
  className?: string;
  count?: number;
  level?: 2 | 3;
}) {
  const Heading = level === 2 ? "h2" : "h3";
  return (
    <details className={`detail-section ${className}`} open={open}>
      <summary>
        <Heading>
          <Icon name={icon} />
          <span>{title}</span>
          {count !== undefined && (
            <span className="section-count" aria-hidden="true">
              {count}
            </span>
          )}
        </Heading>
      </summary>
      <div className="detail-body">{children}</div>
    </details>
  );
}

export function WorkDays({ planned, actual }: { planned: number; actual: number }) {
  const max = Math.max(planned, actual, 1);
  return (
    <div className="work-days" aria-label={`Working days: ${planned} planned, ${actual} used`}>
      <div className="work-days-row">
        <span>Planned</span>
        <span className="day-track" aria-hidden="true">
          <span style={{ width: `${(planned / max) * 100}%` }} />
        </span>
        <b>
          {planned}
          <span className="sr-only"> working days</span>
        </b>
      </div>
      <div className="work-days-row actual">
        <span>Used</span>
        <span className="day-track" aria-hidden="true">
          <span style={{ width: `${(actual / max) * 100}%` }} />
        </span>
        <b>
          {actual}
          <span className="sr-only"> working days</span>
        </b>
      </div>
      <span className="day-unit">Working days</span>
    </div>
  );
}

// Fixed locale and time zone so the server and the browser render the same text.
const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
export const niceDate = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : DATE.format(d);
};
