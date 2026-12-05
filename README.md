# Memory Bank

Compare a new form request with eight fictional cases from **Kestrel Forms**: turning subscription booklets into online investor forms, changing documents, QA and investor support. All funds, people and cases are made up. Case decisions are not industry practice or legal requirements.

Paste a request or choose an example. The result shows the closest case, past work to review for reuse and questions to ask first. Expand the comparison to inspect timelines, outcomes and suggested steps. Source buttons open case notes; the checker confirms source ids exist, **not that the source supports the claim**. The draft headline has no citations. Artifact files are not included.

## Architecture

```text
Request → AI extraction + embedding
        → hybrid ranking: meaning 0.45 + BM25 words 0.20 + attributes 0.35
          + bounded feedback boost (up to ±0.12)
        → score thresholds: strong 0.60 / partial 0.42 / otherwise no precedent
        → rule differences + AI draft using the top three cases
        → source-id and artifact-name checks → reviewable comparison
```

Ranking weights and thresholds are unchanged. Their fit to this new library still needs an API-backed evaluation. Volume is compared only for matching units. A no-precedent result clears history, differences, plan, reuse and lessons, and prioritizes clarification questions. It means no similar case in this library, not that the team has never done the work.

Profiles and briefings use cache keys containing data, index, model configuration and exact prompt hashes; briefing keys also include ordered case ids and the verdict. Ranking runs again on each request. `precompute` bypasses stored results and replaces the output file after a successful run.

Feedback affects ranking when storage succeeds. Storage supports Redis, a local development file, or server memory. The live demo uses memory, which is lost on server restart; it is not durable team learning.

| Path | Purpose |
|---|---|
| `data/cases.json`, `people.json`, `samples.json` | Fictional library, people and six examples with retrieval expectations |
| `data/index.json`, `precomputed.json` | Generated search vectors and cached outputs; currently empty placeholders |
| `lib/cases.ts`, `types.ts` | Library loading and shared work types |
| `lib/search.ts`, `diff.ts` | Ranking, verdicts and rule comparisons |
| `lib/analyze.ts`, `prompts.ts`, `cache.ts` | Extraction, drafting, source-id checks and versioned caches |
| `lib/validate-index.ts`, `scripts/check-index.ts` | Detect missing, unknown, duplicate or stale index entries |
| `lib/llm.ts`, `env.ts`, `feedback.ts` | API client, configuration and feedback storage |
| `app/` | Next.js pages and API routes |
| `tests/`, `scripts/` | Offline regression tests, index generation, precomputation and retrieval evaluation |

## Local verification

All execution in this worktree must use the supplied Docker runner. Example commands, run from this directory:

```bash
bash /Users/ha-laptop/Desktop/hackathon-hq/tools/codex-build/drun.sh --net -- npm ci
bash /Users/ha-laptop/Desktop/hackathon-hq/tools/codex-build/drun.sh -- npm run typecheck
bash /Users/ha-laptop/Desktop/hackathon-hq/tools/codex-build/drun.sh -- npm test
bash /Users/ha-laptop/Desktop/hackathon-hq/tools/codex-build/drun.sh -- npm run build
```

Tests use `node:test` without a network or key. Building the UI does not require generated vectors. The library and How it works pages can be viewed without an AI service.

## Before deployment

`index.json` and `precomputed.json` are deliberately empty after this data replacement. Analysis returns a setup message until the index is rebuilt; it does not silently treat missing vectors as a valid comparison. A configured AI service is needed for uncached requests. Precomputation reduces calls for matching examples, but does not guarantee availability.

In an authorized environment with real API configuration (never committed), run `npm run index`, then `npm run precompute`, `npm run check:index` and `npm run eval`. **Do not deploy analysis until index validation and retrieval evaluation pass.** `check:index` fails for the checked-in empty placeholder; it also checks current case text hashes and vector shape. `eval` exits nonzero if any expected top case or verdict fails. Sample expectations are review targets, not measured results.

The API supports `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL`, `LLM_FALLBACK_MODELS`, `EMBED_MODEL` and `EMBED_DIMENSIONS`. Persistent feedback can use `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`. The restricted Docker runner does not receive host secrets; rebuilding with a real key is left to the reviewer in an authorized environment.
