import { getCases } from "@/lib/cases.ts";
import { LIBRARY_DATA } from "@/lib/library-data.ts";
import { parseLibrary } from "@/lib/libraries.ts";
import { notFound } from "next/navigation";
import MemoryBank from "./MemoryBank.tsx";
import { getProfile } from "@/lib/cache.ts";
import { rank } from "@/lib/search.ts";

export default async function Home({ searchParams }: { searchParams: Promise<{ library?: string | string[] }> }) {
  const query = await searchParams;
  let libraryId;
  try { libraryId = parseLibrary(query.library); } catch { notFound(); }
  const { samples } = LIBRARY_DATA[libraryId];
  const profile = getProfile(samples[0].text, libraryId);
  const match = profile ? rank(profile.profile, samples[0].text, profile.vector, {}, 5, libraryId)[0] : undefined;
  return <MemoryBank key={libraryId} libraryId={libraryId} cases={getCases(libraryId)} preview={match ? { caseId: match.caseId, current: profile?.profile.deadlineDays } : undefined} samples={samples.map(({ label, text, expectVerdict }) => ({ label, text, expectVerdict }))} />;
}
