// Domain model for the Memory Bank.
// A "case" is one piece of past work: a client request, how it was handled,
// how it ended, and what the team learned.

export type Source = "ticket" | "email" | "chat" | "note";

export interface TimelineEntry {
  id: string; // e.g. "KF-101#3", stable so answers can cite it
  date: string; // ISO date
  source: Source;
  author: string;
  text: string;
}

export interface Person {
  name: string;
  role: string;
  status: "active" | "left";
}

export const WORK_TYPES = ["New form build", "Document change", "Form QA", "Investor support"] as const;
export type WorkType = (typeof WORK_TYPES)[number]
  | "Data migration" | "SSO & provisioning" | "Integration" | "Reporting" | "Performance" | "Onboarding & templates"
  | "Order sync & interfaces" | "Login & access" | "Reports & master data" | "Mobile & release incidents" | "Performance & recurring incidents";

export type Outcome = "On time" | "Late" | "Escalated" | "Cancelled";

export interface CaseAttributes {
  systems: string[]; // tools explicitly named in the request
  volume?: number;
  volumeUnit?: string; // e.g. pages, questions, investors
  deadlineDays?: number; // time the client gave us
  languages?: string[]; // human languages explicitly recorded
  region?: string;
  tags: string[];
}

export interface Artifact {
  name: string;
  kind: "script" | "checklist" | "template" | "runbook" | "doc";
  summary: string;
}

export interface PastCase {
  id: string;
  title: string;
  type: WorkType;
  client: { name: string; segment: "Mid-market" | "Enterprise"; industry: string };
  request: string; // what the client originally asked for, in their words
  attributes: CaseAttributes;
  owner: Person;
  team: Person[];
  opened: string;
  closed: string;
  estimateDays: number;
  actualDays: number;
  outcome: Outcome;
  timeline: TimelineEntry[];
  resolution: string;
  lessons: string[];
  askClient?: string[];
  teamChecks?: string[];
  artifacts: Artifact[];
}

// ---- Analysis output ----

export interface RequestProfile {
  summary: string;
  type: WorkType | "Other";
  systems: string[];
  volume?: number;
  volumeUnit?: string;
  deadlineDays?: number;
  languages?: string[];
  region?: string;
  tags: string[];
}

export interface Match {
  caseId: string;
  score: number; // 0..1 final ranking score
  signals: { semantic: number; keyword: number; attributes: number; feedback: number };
  matchedOn: string[]; // human-readable reasons computed in code
}

export type Risk = "high" | "medium" | "low";

export interface Difference {
  dimension: string; // "Volume", "Systems", "Deadline", "People", ...
  before: string; // what the past case had
  now: string; // what the new request has
  risk: Risk;
  note: string;
  source: "rule";
  cites?: string[];
}

export interface Cited {
  text: string;
  cites: string[]; // case ids or timeline entry ids
  date?: string;
  author?: string;
  confirmationType?: "Ask the client" | "Team check";
}

export interface Briefing {
  verdict: "strong precedent" | "partial precedent" | "no precedent";
  headline: string;
  howItWent: Cited[];
  differences: Difference[];
  plan: Cited[];
  reuse: { artifact: string; fromCase: string; why: string }[];
  lessons: (Cited & { from: string; personLeft: boolean })[];
  openQuestions: string[];
}

export interface AnalyzeResult {
  profile: RequestProfile;
  matches: Match[];
  briefing: Briefing;
  suggestedQuestions: SuggestedQuestion[];
  timingsMs: Record<string, number>;
  model: string;
  cached: boolean; // profile + vector served from cache; briefing is always rebuilt
}

export interface SuggestedQuestion {
  question: string;
  noteId: string;
}
