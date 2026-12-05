# Memory Bank

Compare a new form request with eight fictional cases from **Kestrel Forms**: turning subscription booklets into online investor forms, changing documents, QA and investor support. All funds, people and cases are made up. Case decisions are not industry practice or legal requirements.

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

Ranking weights and thresholds are unchanged. On the six example requests, a run with a real API key matched the expected top case and verdict 6 of 6 (5 December 2026). That is a check on the examples, not a measure of accuracy on real work. Volume is compared only for matching units. A no-precedent result clears history, differences, plan, reuse and lessons, and prioritizes clarification questions. It means no similar case in this library, not that the team has never done the work.

Profiles and briefings use cache keys containing data, index, model configuration and exact prompt hashes; briefing keys also include ordered case ids and the verdict. Ranking runs again on each request. `precompute` bypasses stored results and replaces the output file after a successful run.

Feedback is recorded and can nudge ranking when the instance that ranks can read it. Storage supports Redis, a local development file, or server memory. The live demo has no database: votes are held in one server instance, may not reach the next request, and are lost on restart. It is not team learning.

| Path | Purpose |
|---|---|
| `data/cases.json`, `people.json`, `samples.json` | Fictional library, people and six examples with retrieval expectations |
| `data/index.json`, `precomputed.json` | Generated search vectors and cached outputs for the six examples |
| `lib/cases.ts`, `types.ts` | Library loading and shared work types |
| `lib/search.ts`, `diff.ts` | Ranking, verdicts and rule comparisons |
| `lib/analyze.ts`, `prompts.ts`, `cache.ts` | Extraction, drafting, source-id checks and versioned caches |
| `lib/validate-index.ts`, `scripts/check-index.ts` | Detect missing, unknown, duplicate or stale index entries |
| `lib/llm.ts`, `env.ts`, `feedback.ts` | API client, configuration and feedback storage |
| `app/` | Next.js pages and API routes |
| `tests/`, `scripts/` | Offline regression tests, index generation, precomputation and retrieval evaluation |

## Local verification

Run inside a container if you do not trust the dependencies. From this directory:

```bash
npm ci
npm run typecheck
npm test
npm run build
```

Tests use `node:test` without a network or key. Building the UI does not require generated vectors. The library and How it works pages can be viewed without an AI service.

## After changing cases or prompts

With a real API key in the environment (never committed): `npm run index`, `npm run precompute`, `npm run check:index`, `npm run eval`. Analysis refuses to run when the index does not match the case text. A configured AI service is needed for requests that are not one of the six prepared examples. Read the regenerated example results before publishing them: the AI can overstate what a note says.

The API supports `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL`, `LLM_FALLBACK_MODELS`, `EMBED_MODEL` and `EMBED_DIMENSIONS`. Persistent feedback can use `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.
