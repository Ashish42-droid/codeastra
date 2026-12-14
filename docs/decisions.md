# Engineering & Stack Decisions (`docs/decisions.md`)

This document explains why BriefReady follows or refines the reference stack choices in the specification.

## 1. `generateText` + `Output.object` instead of `generateObject` (Vercel AI SDK `7.1.1`)

- **Context:** The original brief suggested `generateObject + Zod schema` in Vercel AI SDK.
- **What we observed:** Inspecting `ai@7.1.1` TypeScript declarations showed `generateObject` is marked `@deprecated` in favor of `generateText` with `output: Output.object({ schema })`.
- **Decision:** Implemented `extractWithLlm` using `generateText` + `Output.object({ schema: LlmExtractionResponseSchema })` in `backend/llm/extract.ts` (with multi-provider failover across `groq`, `openrouter`, `google`, `openai`, and `anthropic` in `backend/llm/provider.ts`) so the build has zero deprecation warnings and stays forward-compatible with AI SDK v7+, while retaining legacy `LLM_PROVIDER`, `LLM_MODEL`, and `LLM_API_KEY` env support.

## 2. Structured Accessible Fields instead of Tiptap Rich Text

- **Context:** Tiptap or plain accessible textareas were permitted for the editable brief.
- **Decision:** Chose native semantic `<input>` / `<textarea>` controls inside `frontend/components/workspace-tabs/brief-editor-panel.tsx`, `checklist-panel.tsx`, and `questions-panel.tsx`, paired with Radix UI primitives (`@radix-ui/react-tabs`, `@radix-ui/react-switch`, `@radix-ui/react-hover-card`).
- **Trade-off:** Frees us from rich-text ProseMirror serialization bugs, keeps `"To be confirmed"` fields visually and programmatically distinct, guarantees straightforward WCAG 2.2 AA form labeling, and keeps client JS smaller. Multi-format exports (`.md`, `.txt`, and `@media print` A4 PDF) still work cleanly.

## 3. Staged SSE Pipeline Progress with Post-Verification Result Gating

- **Context:** Streaming raw LLM tokens directly into the UI creates a risk of briefly showing unverified quotes before the quote-verifier rejects them.
- **Decision:** `POST /api/analyze` streams pipeline lifecycle stages (`guard` -> `rules` with `vagueTerms` -> `llm` -> `verify` -> `result`) when `Accept: text/event-stream` is present, and emits the brief only inside `result` _after_ `verifyQuotes` has downgraded any hallucinated claims. Plain JSON responses remain supported when SSE is not requested.

## 4. Sliding-Window Upstash Rate Limit with In-Memory Fallback

- **Decision:** Configured `@upstash/ratelimit` (`20 requests / 60s / IP`) when `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are set, falling back cleanly to a process-local sliding window in `backend/rate-limit/index.ts` so local development and automated tests run without external Redis credentials.
- **Honest limitation:** On serverless multi-instance production hosts without Upstash env vars configured, in-memory fallback limits apply per server instance rather than globally across edge workers.

## 5. Omitting Sentry by Default

- **Decision:** Omitted `@sentry/nextjs` to avoid shipping extra runtime SDK weight or risking accidental request-body capture, logging only numeric counters and mode enums to server stdout.

## 6. Consolidated Repeated Spans & Contradiction Downgrade (Phase 5)

- **Context:** Testing our 10-case fixture suite (`docs/test-log.md`) revealed two real failure modes in baseline mode: repetitive long briefs emitted 40+ identical finding cards, and contradictory deadlines (`2026-05-01`, `June 20`, `July 15`, `ASAP`) still scored `deadline` as `confirmed`.
- **Decision:** Added `occurrenceCount` consolidation in `backend/pipeline/verification/rule-engine.ts` and deterministic timeline/budget contradiction downgrades in `backend/pipeline/verification/gap-checker.ts`.

## 7. Enterprise B2B Frontend, Accessible Contrast Tuning & 5-Stage SSE Progress

- **Context:** Upgraded BriefReady into an enterprise SaaS interface (inspired by calm clinical precision and clean border hairlines) using `motion@15.0.2` and `@radix-ui/react-accordion@1.3.4`.
- **Contrast adjustment:** In Light mode (`#F7F9FC` canvas / `#FFFFFF` cards), `#69778D` (`~4.35:1`), `#4778E8` text (`3.88:1–4.1:1`), and white text on `#4778E8` (`~3.95:1`) fall below the 4.5:1 WCAG AA contrast threshold. We tuned muted copy to `#526077` (`>5.5:1`), used `#2856BD` for readable blue accent labels/hover states (`>6.0:1`), used `#101D35` / `#182B49` for dark-navy buttons with white text, kept `#4778E8` for borders/icons/focus rings, and paired status accents (`#16865D`, `#C58A25`, `#D65B62`) with high-contrast badge text (`#0E5E41`, `#85580A`, `#9B232B`) on light pastel chips.
- **9-section brief mapping without changing `backend/pipeline/*` core rules:** `frontend/lib/export/brief-export.ts` deterministically projects verified `AnalyzeResponse` fields and confirmed items into the 9 Project Brief sections (`Project Overview`, `Deliverables`, `Core Features`, `Constraints`, `Timeline`, `Responsibilities`, `Technical Requirements`, `Target Audience`, `Acceptance Criteria`) while preserving `"To be confirmed"` on every unverified decision.
- **Real 5-stage SSE telemetry:** Extended `AnalyzeStageEvent` in `backend/pipeline/orchestrator.ts` to emit `gaps` (`Identifying missing decisions...`) and `brief` (`Building project brief...`) alongside `guard`, `rules`, `llm`, and `verify`, so the UI progress indicator tracks genuine backend execution without faking timers.

## 8. Standalone Railway Backend (`backend/`) & Vercel Frontend (`frontend/`) Separation

- **Context:** Split the project into two completely independent deployable packages under pnpm workspaces (`backend/` and `frontend/`) so Railway builds only `backend/` (`Root Directory = backend`) and Vercel builds only `frontend/` (`Root Directory = frontend`) with zero cross-folder runtime imports.
- **Decisions:**
  - Replaced `NextResponse.json` in `backend/api/*.ts` with standard Web `Response.json` and added `backend/server.ts` (zero-dependency `node:http` server with CORS via `FRONTEND_URL` and live SSE streaming on `PORT`).
  - Added self-contained `frontend/lib/api/brief-contract.ts` + `frontend/lib/api/client.ts` (`NEXT_PUBLIC_API_URL`) + dynamic CSP `connect-src` / `frontend/app/api/*` route handlers and fallback `/api/feedback` support.
  - Locked parity between `frontend/lib/api/brief-contract.ts` / `frontend/lib/import/examples.ts` and `backend/pipeline` via automated Vitest sync assertions in `tests/unit/client-helpers.test.ts`.

## 9. UTF-16 Index-Preserving Decoy Shield & Timestamp Normalization (Round 3)

- **Context:** In Round 2 `rules-only` mode, explicit figures inside attacker prompt-injection decoys (`fake quote "10 pages approved for $50000"`) or pasted code (`fetch("https://api.example.com/orders")`) still matched regex rules. Naively deleting decoy substrings would shift character indices and break verbatim `start`/`end` highlight spans. Additionally, chat turn header timestamps (`Alice (2026-05-01 10:00):`) could be misread by date regexes as launch deadlines.
- **Decision:** Implemented `buildDecoyMaskedText()` in `backend/pipeline/ingestion/decoy-mask.ts` using UTF-16 code units (`text.split('')`) rather than `Array.from(text)` so surrogate-pair emojis before a decoy never shift indices relative to `String.prototype.matchAll`. Decoys, code blocks, XML/HTML tags, and thread header timestamps are replaced with spaces at exact indices strictly in the shadow fed to `runRuleEngine()`.
- **Trade-off:** Keeps original source text untouched for quote verification and UI provenance highlighting while dropping false positive extractions on `06-prompt-injection` (`2/10 -> 0/10`) and `10-code-pasted`.

## 10. Chronological Override Ledger vs. Contradiction Downgrades (Round 3)

- **Context:** Multi-turn chat/email threads often refine earlier estimates (`Alice [10:00]: Budget $3000` -> `Alice [14:30]: Update budget to $4500`). Treating sequential revisions identically to single-message contradictions unfairly penalized clarity.
- **Decision:** `resolveChronologicalOverrides()` in `backend/pipeline/ingestion/source-chunks.ts` distinguishes multi-chunk chronological updates (recording explicit `supersededBy` links in `ChronologicalOverride[]` and letting the newest authoritative turn win) from unresolved single-turn conflicts (which `gap-checker.ts` still downgrades to `Unclear`).

## 11. Guided Decision Option Charts Preserving "No Silent Assumptions" (Round 3)

- **Context:** Real clients frequently leave technical scoping questions unanswered because they do not know what valid choices look like.
- **Decision:** Attached structured **Option Charts** (3–4 concrete presets + customizable fill-in template per `KeyDecisionId`) via `backend/pipeline/generation/option-charts.ts` and `frontend/components/workspace-tabs/option-chart-selector.tsx`.
- **Why invariant-safe:** Selecting a preset fills an explicit editable phrase (`"Target launch timeline: within 4 weeks (fixed milestone)."`), which the client explicitly reviews and submits into the `[Client Clarification]` revision before `verifyQuotes()` confirms it verbatim. BriefReady still never auto-assumes an unsubmitted option.

## 12. Scoped Clarification Store (`@upstash/redis` + Memory Fallback & 4s Polling) (Round 3)

- **Context:** Sharing a client link requires persistent token state and live builder updates without introducing heavy user auth databases or WebSocket infrastructure on stateless hosts.
- **Decision:** Built `backend/clarify/store.ts` with `@upstash/redis` (`CLARIFY_TTL_SECONDS = 604800`, 7 days default) and automatic process-local `Map` fallback, paired with `withClarifyTokenLock` per-token serialization, `DELETE /api/clarify/:token` revocation, ~4s active polling + `window.focus` + manual **Check reply**, and `localStorage` persistence of active share tokens across reloads.

## 13. Zero-PAT Quote-Grounded Engineering Milestone Export (Round 3)

- **Context:** Converting confirmed scope into engineering backlog tasks should never require agencies or judges to grant GitHub Personal Access Tokens or OAuth write scopes during evaluation.
- **Decision:** Implemented `frontend/lib/export/milestone-export.ts` emitting four auth-free artifacts (`GitHub Issues Markdown`, `CSV`, pre-filled `github.com/<owner>/<repo>/issues/new?...` deep links, and GitHub REST API JSON), pinning every ready task to its verified client quote & source chunk while marking missing prerequisites `Blocked: To be confirmed`.

## 14. Post-Analysis 2-Path Chooser, Starter Blueprint Exclusions & Step-by-Step Chatbot (Round 3 UX)

- **Context:** Solo judges and first-time clients needed zero-walkthrough clarity right after 1st analysis—especially when facing 10 missing decisions or unsure how to phrase scope restrictions. Additionally, loading a Starter Blueprint only in the UI risks losing `v1` scope exclusions unless they pass quote verification cleanly.
- **Decision:** Added `frontend/lib/scoping/scoping-templates.ts` and `frontend/components/workspace-tabs/guided-scoping-assistant.tsx` inside both the workspace (`frontend/components/workbench/results-workspace.tsx`) and `/c/[token]` (`List View | Step-by-Step Chatbot` toggle). Blueprint `restrictions[]` pre-fill an editable `v1 Scope Restrictions & Exclusions` field (`EXCLUSIONS_DRAFT_KEY`), submit verbatim under `[Follow-up Answers]`/`[Client Clarification]`, verify cleanly as `Confirmed` `constraint` findings (`rule-engine.ts` + `gap-checker.ts`), and appear directly in Project Brief `Constraints`, exports, and Milestones—without ever inventing unsubmitted facts.
- **Visual Performance Decision:** Implemented the landing showcase (`frontend/components/landing/interactive-hero-preview.tsx`) and 5-node interactive pipeline (`interactive-flowchart-3d.tsx`) using lightweight GPU-accelerated CSS 3D transforms (`perspective`, `transform-style: preserve-3d`, `prefers-reduced-motion` flat fallback) instead of heavyweight WebGL/Three.js bundles.
