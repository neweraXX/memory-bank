# Memory Bank

Choose a library: **Form digitisation** (default, 8 original cases and 6 examples), **Software delivery** (28 original cases and 6 examples), or **Application support (L1)** (10 new fictional cases and 6 examples). The `?library=forms|it|support` parameter follows navigation. Each library has separate cases, people, work types, prompts, BM25 statistics, vectors, caches and feedback. No precedent means no relevant case in the selected library, never that the team has never done the work.

The support cases pair order sync/interface queues, login/permissions, reports/catalogue imports, mobile/release incidents, and peak/recurring slowness. Every pair has different outcomes. All support organisations, products and people are invented; two contributors have left. Each case has six ticket, email, chat or note entries.

Paste a request or choose an example. The result shows the closest case, past work to review and questions to ask first. History and lessons are copied word for word from that case, with source links. The headline combines its title, id, planned/actual working days and outcome. Artifact descriptions are copied from saved summaries; files are not attached. AI reads the request and can suggest questions grounded in notes from similar cases; the visible source note explains each suggestion. Code copies past case history from saved notes.

## Architecture

```text
Request → AI reads the request + embedding
        → hybrid ranking: meaning 0.45 + BM25 words 0.20 + attributes 0.35
          + bounded feedback boost (up to ±0.12)
        → score thresholds: strong 0.60 / partial 0.42 / otherwise no precedent
        → AI suggests questions from notes in up to three qualifying cases
        → code builds a fresh comparison from the closest qualifying case
        → saved notes + lessons + artifact summaries + fixed difference rules
```

Ranking weights and thresholds are unchanged. Volume is compared only for matching units. Past case content is shown only for matches at or above the partial threshold. A no-precedent result has no history, differences, plan, reuse or lessons. Strong matches use `askClient` and `teamChecks`; partial matches have no plan and ask whether each saved check applies. The client reply includes only shared client-facing questions and `askClient` for strong matches. AI questions are internal review prompts, shown beside their source notes, and never copied into the client reply. Sample expectations need evaluation with real embeddings; they are not claims of measured accuracy.

Request profiles, vectors and filtered AI questions are cached. Question cache keys include request text, matched case ids and scores, verdict and question prompt version; cached suggestions pass the same source and language filters as fresh ones. Old precomputed files containing briefings remain readable, but their old profile keys miss and their briefings are ignored. Ranking and briefing construction run again on every request. `precompute` generates profiles, vectors and question suggestions for examples, replaces each library's output file after a successful run, and paces requests by 25 seconds across library boundaries.

Generated indices and precomputed files are never edited by hand. Index readiness checks hash exactly `caseText`, the text embedded by `build-index`; confirmation fields do not change this text or require new vectors. Analysis returns 503 before calling AI for a missing/stale index. Request profiles and vectors need the AI service when not cached; question suggestions have a 20-second single-call timeout and failures leave the comparison intact.

Feedback is recorded and can nudge ranking when the instance that ranks can read it. Storage supports Redis, a local development file, or server memory. The live demo has no database: votes are held in one server instance, may not reach the next request, and are lost on restart. It is not team learning.

| Path | Purpose |
|---|---|
| `data/libraries/<id>/{cases,people,samples,config}.json` | Isolated source data and library name, description, work types, volume units and prompt context |
| `data/libraries/<id>/{index,precomputed}.json` | Generated case vectors and optional cached request profiles, vectors and filtered questions |
| `lib/libraries.ts`, `library-data.ts` | Client-safe configuration and server data registry |
| `lib/cases.ts`, `types.ts` | Library loading and shared work types |
| `lib/search.ts`, `diff.ts` | Ranking, verdicts and rule comparisons |
| `lib/analyze.ts`, `prompts.ts`, `cache.ts` | Request extraction and versioned profile/vector caches |
| `lib/briefing.ts`, `confirmations.ts` | Deterministic briefing and shared confirmations |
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

With a real API key supplied safely as an environment variable (never committed), rebuild an index only when embedded case text or embedding configuration changes. Regenerate profiles/vectors with `npm run precompute` after extraction prompt or cache schema changes. Run `npm run check:index` and `npm run eval` in the container. All four scripts default to all three libraries, or accept `--library it` (npm usage: `npm run index -- --library it`). Scripts read environment variables, not secret files. `eval` reports top-1 only for examples with expected case ids; examples expecting no case have a separate count and no-precedent check. It exits nonzero for missing indices, API errors, wrong top matches or wrong verdicts. Review regenerated examples before publishing.

`POST /api/analyze` accepts `{ "text": "...", "library": "it" }`; omission defaults to forms, unknown ids return 400. Feedback POST accepts the same library field with `caseId`, `workType` and `useful`; a foreign case or work type returns 400. Feedback GET accepts `?library=it`. Redis keys, local files and memory votes are separated by library; legacy unscoped votes are not imported.

The API supports `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL`, `LLM_FALLBACK_MODELS`, `EMBED_MODEL` and `EMBED_DIMENSIONS`. Persistent feedback can use `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.
