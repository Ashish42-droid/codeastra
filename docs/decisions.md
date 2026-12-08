# Engineering & Stack Decisions (`docs/decisions.md`)

This document explains why BriefReady follows or refines the reference stack choices in the specification.

## 1. `generateText` + `Output.object` instead of `generateObject` (Vercel AI SDK `7.1.1`)

- **Context:** The original brief suggested `generateObject + Zod schema` in Vercel AI SDK.
- **What we observed:** Inspecting `ai@7.1.1` TypeScript declarations showed `generateObject` is marked `@deprecated` in favor of `generateText` with `output: Output.object({ schema })`.
- **Decision:** Implemented `extractWithLlm` using `generateText` + `Output.object({ schema: LlmExtractionResponseSchema })` in `lib/llm/extract.ts` so the build has zero deprecation warnings and stays forward-compatible with AI SDK v7+, while retaining exact provider-agnostic env configuration (`LLM_PROVIDER`, `LLM_MODEL`, `LLM_API_KEY`).

## 2. Structured Accessible Fields instead of Tiptap Rich Text

- **Context:** Tiptap or plain accessible textareas were permitted for the editable brief.
- **Decision:** Chose native semantic `<input>` / `<textarea>` controls inside `components/brief-editor-panel.tsx`, `checklist-panel.tsx`, and `questions-panel.tsx`, paired with Radix UI primitives (`@radix-ui/react-tabs`, `@radix-ui/react-switch`, `@radix-ui/react-hover-card`).
- **Trade-off:** Frees us from rich-text ProseMirror serialization bugs, keeps `"To be confirmed"` fields visually and programmatically distinct, guarantees straightforward WCAG 2.2 AA form labeling, and keeps client JS smaller. Multi-format exports (`.md`, `.txt`, and `@media print` A4 PDF) still work cleanly.

## 3. Staged SSE Pipeline Progress with Post-Verification Result Gating

- **Context:** Streaming raw LLM tokens directly into the UI creates a risk of briefly showing unverified quotes before the quote-verifier rejects them.
- **Decision:** `POST /api/analyze` streams pipeline lifecycle stages (`guard` -> `rules` with `vagueTerms` -> `llm` -> `verify` -> `result`) when `Accept: text/event-stream` is present, and emits the brief only inside `result` _after_ `verifyQuotes` has downgraded any hallucinated claims. Plain JSON responses remain supported when SSE is not requested.

## 4. Sliding-Window Upstash Rate Limit with In-Memory Fallback

- **Decision:** Configured `@upstash/ratelimit` (`20 requests / 60s / IP`) when `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are set, falling back cleanly to a process-local sliding window in `lib/rate-limit/index.ts` so local development and automated tests run without external Redis credentials.
- **Honest limitation:** On serverless multi-instance production hosts without Upstash env vars configured, in-memory fallback limits apply per server instance rather than globally across edge workers.

## 5. Omitting Sentry by Default

- **Decision:** Omitted `@sentry/nextjs` to avoid shipping extra runtime SDK weight or risking accidental request-body capture, logging only numeric counters and mode enums to server stdout.

## 6. Consolidated Repeated Spans & Contradiction Downgrade (Phase 5)

- **Context:** Testing our 10-case fixture suite (`docs/test-log.md`) revealed two real failure modes in baseline mode: repetitive long briefs emitted 40+ identical finding cards, and contradictory deadlines (`2026-05-01`, `June 20`, `July 15`, `ASAP`) still scored `deadline` as `confirmed`.
- **Decision:** Added `occurrenceCount` consolidation in `backend/pipeline/rule-engine.ts` and deterministic timeline/budget contradiction downgrades in `backend/pipeline/gap-checker.ts`.

## 7. Enterprise B2B Frontend, Accessible Contrast Tuning & 5-Stage SSE Progress

- **Context:** Upgraded BriefReady into an enterprise SaaS interface (inspired by calm clinical precision and clean border hairlines) using `motion@15.0.2` and `@radix-ui/react-accordion@1.3.4`.
- **Contrast adjustment:** In Light mode (`#F7F9FC` canvas / `#FFFFFF` cards), `#69778D` (`~4.35:1`), `#4778E8` text (`3.88:1–4.1:1`), and white text on `#4778E8` (`~3.95:1`) fall below the 4.5:1 WCAG AA contrast threshold. We tuned muted copy to `#526077` (`>5.5:1`), used `#2856BD` for readable blue accent labels/hover states (`>6.0:1`), used `#101D35` / `#182B49` for dark-navy buttons with white text, kept `#4778E8` for borders/icons/focus rings, and paired status accents (`#16865D`, `#C58A25`, `#D65B62`) with high-contrast badge text (`#0E5E41`, `#85580A`, `#9B232B`) on light pastel chips.
- **9-section brief mapping without changing `backend/pipeline/*` core rules:** `frontend/lib/export.ts` deterministically projects verified `AnalyzeResponse` fields and confirmed items into the 9 Project Brief sections (`Project Overview`, `Deliverables`, `Core Features`, `Constraints`, `Timeline`, `Responsibilities`, `Technical Requirements`, `Target Audience`, `Acceptance Criteria`) while preserving `"To be confirmed"` on every unverified decision.
- **Real 5-stage SSE telemetry:** Extended `AnalyzeStageEvent` in `backend/pipeline/orchestrator.ts` to emit `gaps` (`Identifying missing decisions...`) and `brief` (`Building project brief...`) alongside `guard`, `rules`, `llm`, and `verify`, so the UI progress indicator tracks genuine backend execution without faking timers.

## 8. Standalone Railway Backend (`backend/`) & Vercel Frontend (`frontend/`) Separation

- **Context:** Split the project into two completely independent deployable packages under pnpm workspaces (`backend/` and `frontend/`) so Railway builds only `backend/` (`Root Directory = backend`) and Vercel builds only `frontend/` (`Root Directory = frontend`) with zero cross-folder runtime imports.
- **Decisions:**
  - Replaced `NextResponse.json` in `backend/api/*.ts` with standard Web `Response.json` and added `backend/server.ts` (zero-dependency `node:http` server with CORS via `FRONTEND_URL` and live SSE streaming on `PORT`).
  - Added self-contained `frontend/lib/brief-contract.ts` + `frontend/lib/api.ts` (`NEXT_PUBLIC_API_URL`) + dynamic CSP `connect-src` / optional `BACKEND_URL` rewrite support in `frontend/next.config.ts`.
  - Locked parity between `frontend/lib/brief-contract.ts` / `frontend/lib/examples.ts` and `backend/pipeline` via automated Vitest sync assertions in `tests/unit/client-helpers.test.ts`.
