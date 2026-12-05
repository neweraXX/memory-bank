import { LIBRARY_IDS, parseLibrary, type LibraryId } from "../lib/libraries.ts";

export function selectedLibraries(args = process.argv.slice(2)): LibraryId[] {
  if (!args.length) return [...LIBRARY_IDS];
  if (args.length === 2 && args[0] === "--library") return [parseLibrary(args[1])];
  if (args.length === 1 && args[0].startsWith("--library=")) return [parseLibrary(args[0].slice(10))];
  throw new Error("Usage: [--library forms|it|support]; omit to run all libraries");
}
