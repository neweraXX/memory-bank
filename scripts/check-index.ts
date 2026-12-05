import { assertIndexReady } from "../lib/validate-index.ts";

try {
  assertIndexReady();
  console.log("Case index matches the current library.");
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
