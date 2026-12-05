import { assertIndexReady } from "../lib/validate-index.ts";
import { selectedLibraries } from "./libraries.ts";

for (const libraryId of selectedLibraries()) {
  try {
    assertIndexReady(libraryId);
    console.log(`${libraryId}: index matches the current library.`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
