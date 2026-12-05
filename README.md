# Memory Bank

Choose a library: **Form digitisation** (default, 8 original cases and 6 examples), **Software delivery** (28 original cases and 6 examples), or **Application support (L1)** (10 new fictional cases and 6 examples). The `?library=forms|it|support` parameter follows navigation. Each library has separate cases, people, work types, prompts, BM25 statistics, vectors, caches and feedback. No precedent means no relevant case in the selected library, never that the team has never done the work.

The support cases pair order sync/interface queues, login/permissions, reports/catalogue imports, mobile/release incidents, and peak/recurring slowness. Every pair has different outcomes. All support organisations, products and people are invented; two contributors have left. Each case has six ticket, email, chat or note entries.

Paste a request or choose an example. The result shows the closest case, past work to review and questions to ask first. Expand the comparison to inspect timelines, outcomes and suggested steps. Source buttons open case notes; the checker confirms source ids exist, **not that the source supports the claim**. The draft headline has no citations. Artifact files are not included.

## Architecture

```text
Request → AI extraction + embedding
        → hybrid ranking: meaning 0.45 + BM25 words 0.20 + attributes 0.35
          + bounded feedback boost (up to ±0.12)
        → score thresholds: strong 0.60 / partial 0.42 / otherwise no precedent
        → rule differences + AI draft using the top three cases
        → source-id and artifact-name checks → reviewable comparison
```

Ranking weights and thresholds are unchanged. Volume is compared only for matching units. A no-precedent result clears history, differences, plan, reuse and lessons, and prioritizes clarification questions. Sample expectations in IT and support need evaluation with real embeddings; they are not claims of measured accuracy.

Profiles and briefings use cache keys containing library id, data, library configuration, index, embedding configuration and exact prompt hashes; briefing keys also include ordered case ids and the verdict. Ranking runs again on each request. `precompute` bypasses stored results and replaces each library's output file after a successful run, pacing requests by 25 seconds even across library boundaries.

Forms case content and its index are preserved unchanged. IT and support indices intentionally have `entries: []`. All precomputed stores are empty: the library namespace changed the forms cache keys, so the old results are invalid. No vectors or briefings have been fabricated. Analysis returns 503 before calling AI for a missing/stale index. Forms analysis needs a real AI service until precomputed results are regenerated.

Feedback is recorded and can nudge ranking when the instance that ranks can read it. Storage supports Redis, a local development file, or server memory. The live demo has no database: votes are held in one server instance, may not reach the next request, and are lost on restart. It is not team learning.

| Path | Purpose |
|---|---|
| `data/libraries/<id>/{cases,people,samples,config}.json` | Isolated source data and library name, description, work types, volume units and prompt context |
| `data/libraries/<id>/{index,precomputed}.json` | Real generated vectors and optional results; intentional empty stores require regeneration |
| `lib/libraries.ts`, `library-data.ts` | Client-safe configuration and server data registry |
| `lib/cases.ts`, `types.ts` | Library loading and shared work types |
| `lib/search.ts`, `diff.ts` | Ranking, verdicts and rule comparisons |
| `lib/analyze.ts`, `prompts.ts`, `cache.ts` | Extraction, drafting, source-id checks and versioned caches |
| `lib/validate-index.ts`, `scripts/check-index.ts` | Detect missing, unknown, duplicate or stale index entries |
| `lib/llm.ts`, `env.ts`, `feedback.ts` | API client, configuration and feedback storage |
| `app/` | Next.js pages and API routes |
| `tests/`, `scripts/` | Offline regression tests, index generation, precomputation and retrieval evaluation |

## Local verification

Run these inside a Node 22 container after `npm ci`:

```bash
npm run typecheck
npm test
npm run build
```

Tests use `node:test` without a network or key. Building the UI does not require generated vectors. The library and How it works pages can be viewed without an AI service.

## Colours and browser review

The app uses one light palette (Ink): 27 colour roles at the top of `app/globals.css`, with the approved values kept in `tests/fixtures/ink-tokens.css`. `npm run check:colors` rejects absolute colours outside that block and also runs during build. Do not use text tokens for action backgrounds, charts, focus, selection or risk states.

`scripts/run-preview.sh` runs a browser review at 1440 and 390 pixels inside a Playwright container (`mcr.microsoft.com/playwright:v1.58.0-noble`). Screenshots go to the ignored `shots/` folder. Its side-by-side comparison needs local reference screenshots that are not part of this repository.

## After changing cases or prompts

With a real API key supplied safely as an environment variable (never committed), run `npm run index`, `npm run precompute`, `npm run check:index`, `npm run eval` in the container. All four scripts default to all three libraries, or accept `--library it` (npm usage: `npm run index -- --library it`). Rebuild only IT/support to retain the original forms vectors. Scripts read environment variables, not secret files. `eval` exits nonzero for any missing index, API error, wrong top match or wrong verdict. Review regenerated examples before publishing.

`POST /api/analyze` accepts `{ "text": "...", "library": "it" }`; omission defaults to forms, unknown ids return 400. Feedback POST accepts the same library field with `caseId`, `workType` and `useful`; a foreign case or work type returns 400. Feedback GET accepts `?library=it`. Redis keys, local files and memory votes are separated by library; legacy unscoped votes are not imported.

The API supports `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL`, `LLM_FALLBACK_MODELS`, `EMBED_MODEL` and `EMBED_DIMENSIONS`. Persistent feedback can use `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.
