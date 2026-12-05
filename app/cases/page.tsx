import { getCases } from "@/lib/cases.ts";
import { parseLibrary } from "@/lib/libraries.ts";
import { notFound } from "next/navigation";
import CaseLibrary from "./CaseLibrary.tsx";

export const metadata = { title: "Case library | Memory Bank" };

export default async function Page({ searchParams }: { searchParams: Promise<{ library?: string | string[] }> }) {
  const query = await searchParams;
  let libraryId;
  try { libraryId = parseLibrary(query.library); } catch { notFound(); }
  return <CaseLibrary key={libraryId} libraryId={libraryId} cases={getCases(libraryId)} />;
}
