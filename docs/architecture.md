# BriefReady Architecture

BriefReady transforms unstructured client inquiries (multi-file uploads and multi-turn chat/email transcripts) into a quote-verified project brief, 10-decision readiness checklist, guided `/c/[token]` client clarification portal, `v1 → v2` scope diff, 1-page Mutual Kickoff Scope Receipt, and quote-grounded milestone plan without silently inventing requirements.

## End-to-End Pipeline, Classifier Routing & Portal Flow

```mermaid
flowchart TD
  U["Browser UI (Next.js 16 + React 19 + Motion)"] -->|"Local parsing: .pdf (unpdf), .docx (fflate),\n.eml/.md/.txt + up to 5 files / 30 chunks"| IMP["document-import.ts"]
  IMP -->|"Optional client-side PII masking"| R["redactSensitiveInfo()"]
  R -->|"POST /api/analyze (SSE or JSON)"| RL{"Rate Limiter (20 req/min/IP)\nUpstash Redis or In-Memory"}
  RL -->|"Limit exceeded"| E429["HTTP 429 JSON error"]
  RL -->|"Allowed"| C0["1. Source Chunks & Input Guard\n24,000 chars / 30 chunks max,\nWhatsApp/Slack/Email turn parser,\nlanguage & injection notices"]
  C0 -->|"Invalid input"| E400["HTTP 400 clean JSON error"]
  C0 -->|"SSE: guard -> Cleaned text"| DM["2. UTF-16 Index-Preserving Decoy Shield\nMasks fenced/inline code, JSON/YAML/SQL,\nHTML/XML tags, quoted > replies,\n'fake quote' decoys & thread header timestamps"]
  DM --> S2["3. Deterministic Rule Engine\n71-entry lexicon.json + regex spans\n(multi-currency incl. INR K/L/Cr, dates, exclusions)"]
  S2 -->|"SSE: rules + vagueTerms"| CLS["4. Pre-LLM Deterministic Classifier\ntrivial-vague | standard | complex-adversarial\n+ domainProfile + signal flags"]
  CLS -->|"Complexity-aware tier routing +\nsignal-specific prompt & token budget"| S3{"5. Optional Multi-Provider LLM\nGroq / OpenRouter / Gemini / OpenAI / Claude\n(temperature: 0, maxOutputTokens, retry)"}
  S3 -->|"API key missing / timeout / error"| FB["Automatic Rules-Only Fallback"]
  S3 -->|"Candidate items (max-1 quote-repair retry\non complex-adversarial if >=3 downgrades)"| S4["6. Provenance-Pinned Quote Verifier\nCase/whitespace/smart-quote normalization,\nlatest-chunk pin + global/local offsets,\ndowngrades unverified claims -> Missing"]
  FB --> OV
  S4 --> OV["7. Chronological Override Ledger\nSupersedes older conflicting scalar values\nwith newer turn/chunk (supersededBy)"]
  OV --> S5["8. Gap Checker & Feasibility Matrix\n10 Key Decisions + 5 cross-slot rules\n(Multi-currency Scope x Budget x Timeline)"]
  S5 -->|"SSE: gaps"| S6["9. Brief, Option Charts & Revision Diff\n9 brief sections ('To be confirmed' fallback),\n59-preset Option Charts, v1->v2 diff"]
  S6 -->|"SSE: brief -> result"| OUT["Verified AnalyzeResponse\n-> Two-Pane X-Ray + Iron Triangle + Milestones"]

  OUT -->|"POST /api/clarify"| PORTAL["Clarify Store (@upstash/redis / Memory)\n7-day TTL (604,800s) + DELETE revoke"]
  PORTAL -->|"GET /c/[token]"| CUI["Client Clarification Portal (/c/[token])\nList / Step-by-Step Chatbot + Option Charts + Sign-Off"]
  CUI -->|"POST /api/clarify/:token/submit"| PORTAL
  PORTAL -->|"Automatic pipeline re-run + v1->v2 diff\n(4s poll + window.focus + Check reply)"| OUT
```

## Module Responsibilities (`backend/` & `frontend/`)

### Backend (`backend/` — Railway `node:http`)

- **`backend/server.ts` & `backend/railway.json`:** Standalone HTTP server listening on `0.0.0.0:${PORT:-4000}` with wildcard/configured CORS (`GET, POST, DELETE, OPTIONS` via `FRONTEND_URL`), graceful shutdown, `GET /api/health`, `POST /api/analyze` (SSE + JSON), `/api/clarify` endpoints, and `POST /api/feedback`.
- **`backend/schemas/brief.ts`:** Shared Zod schemas and TypeScript contracts (`SourceChunk`, `VerifiedItem`, `ChronologicalOverride`, `FeasibilityWarning`, `ScopeRevisionDiff`, `OptionChartSpec`, `ExtractionClassificationSummary`, `ClarifySessionPublic`, `FeedbackRequestSchema`, `MAX_INPUT_CHARS = 24_000`, `MAX_IMPORT_FILES = 5`, `MAX_SOURCE_CHUNKS = 30`).
- **`backend/pipeline/ingestion/source-chunks.ts`:** Parses multi-turn WhatsApp/Slack/email headers (`speaker` + `timestamp`, guarding against classifying body labels like `Budget: $3000` as speaker turns), normalizes multi-doc `SourceChunk[]` offsets, pins `sourceId`/`pageOrSection`/`localStart`/`localEnd`, and runs `resolveChronologicalOverrides()` so newer turns cleanly supersede earlier scalar decisions.
- **`backend/pipeline/ingestion/decoy-mask.ts`:** Generates a length-exact UTF-16 shadow (`text.split('')`) masking fenced/inline code, script/HTML/XML tags, JS/TS declarations, JSON/YAML/SQL snippets, multi-line `/* ... */` comments, email quoted reply lines (`^>.*$` / `On ... wrote:` trailers), `"fake quote ..."` prompt-injection clauses, and line-start chat header timestamps before deterministic rules run, emitting exact `maskedSpans` (`decoySpans`) for Surgical X-Ray UI rendering.
- **`backend/pipeline/ingestion/input-guard.ts`:** Enforces `24,000`-char and `30`-chunk limits, strips control characters, emits script-specific non-English notices, prompt-injection warnings, and source-code notices.
- **`backend/pipeline/verification/rule-engine.ts` + `backend/data/lexicon.json`:** Extracts money (including USD, EUR, GBP, and Indian shorthand `50K INR`, `2.5 Lakhs`, `2.5L`, `1.5 Cr`, `₹1,50,000`), page counts, dates, platforms, content ownership, verbatim negative-boundary exclusions (`extractNegativeBoundaryFindings` -> `outOfScope`), and 71 vague/domain lexicon entries with `occurrenceCount` deduplication.
- **`backend/llm/classifier.ts`:** Deterministic pre-LLM classifier (`classifyExtractionInput`) assigning `complexityTier` (`trivial-vague` | `standard` | `complex-adversarial`), `domainProfile` (`marketing-site` | `saas-webapp` | `ecommerce` | `mobile-app` | `booking-service` | `general` after stripping negative exclusions), 5 active signal flags (`hasMultiTurn`, `hasDecoys`, `hasIndianCurrency`, `hasNonEnglish`, `hasNegativeExclusions`), and `recommendedBudget` (`maxOutputTokens`, `perProviderTimeoutMs`, `preferTier`).
- **`backend/llm/provider.ts`, `prompt.ts`, `extract.ts`:** Complexity-aware routing across `LLM_API_KEY` (auto-inferred provider), `OPENROUTER_API_KEY`, `GROQ_API_KEY`, and legacy vendor keys with round-robin multi-key rotation and cooldown failover; builds signal-conditional prompts + compact calibration (`temperature: 0`, `topP: 1`, `maxOutputTokens`); keeps untrusted input escaped inside `<project_request>` delimiters.
- **`backend/pipeline/verification/quote-verifier.ts`:** Enforces **No Silent Assumptions** — verifies every `Confirmed` and `Unclear` quote verbatim against cleaned source text, pinning duplicate occurrences to the chronologically latest active chunk; strips unverified quotes and downgrades them to `Missing`.
- **`backend/pipeline/verification/gap-checker.ts`:** Evaluates all 10 mandatory key decisions, normalizes USD/EUR/GBP/INR currencies before contradiction/feasibility checks, flags genuine same-turn/unresolved conflicts with exact `itemIds`, and runs 5 cross-slot feasibility rules (`Scope × Budget × Timeline × Content Ownership`).
- **`backend/pipeline/generation/option-charts.ts`:** Generates 59 clickable presets (5–6 clear choices per `KeyDecisionId` plus vague style presets) + customizable fill-in templates ensuring clients submit clear phrases that pass `verifyQuotes()`.
- **`backend/pipeline/verification/revision-diff.ts`:** Computes immutable `v1 → v2` deltas (`scoreBefore`, `scoreAfter`, `scoreDelta`, transitions distinguishing clarification vs conflict downgrades, `changedItems`).
- **`backend/pipeline/orchestrator.ts`, `index.ts` & `backend/api/analyze.ts`:** Orchestrates the pipeline over SSE or JSON, triggering up to 1 targeted paraphrase-repair retry when `complex-adversarial` extraction suffers `>= 3` downgrades (`>= 10s` remaining budget), attaching `classification` telemetry without logging raw user text or API keys.
- **`backend/clarify/store.ts` & `backend/api/clarify.ts`:** Manages `/api/clarify`, `/api/clarify/:token`, `/api/clarify/:token/submit`, and `DELETE /api/clarify/:token` (`MAX_CLARIFY_BODY_BYTES = 384 KB`, per-token submission lock `withClarifyTokenLock`, duplicate no-op `409` guard, `outOfScope` persistence) with `@upstash/redis` (`CLARIFY_TTL_SECONDS = 604800`) and automatic in-memory fallback.
- **`backend/api/feedback.ts`:** Validated `POST /api/feedback` issue/feedback listener with `20/min/IP` rate limiting, CR/LF header sanitization, `AbortSignal.timeout(8000)`, optional Resend API dispatch, and verified `mailto:` fallback targeting `xyzmishra220@gmail.com`.
- **`backend/rate-limit/index.ts`:** Sliding-window `20 req/min/IP` rate limiter with Upstash Redis + in-memory fallback.

### Frontend (`frontend/` — Vercel Next.js 16 App Router)

- **`frontend/lib/api/brief-contract.ts` & `client.ts`:** Strictly synced standalone TypeScript mirror of `backend/schemas/brief.ts` (parity verified by unit tests) plus API endpoint normalization & failure diagnostics.
- **`frontend/lib/import/document-import.ts` & `redact.ts`:** Browser-local multi-file extractor supporting up to 5 files (`.txt`, `.md`, `.eml`, `.docx` via `fflate`, selectable `.pdf` via `unpdf`) with page/section chunking, empty/corrupt/scanned-PDF guards, and optional client-side email/phone PII masking.
- **`frontend/lib/scoping/option-charts.ts` & `components/workspace-tabs/option-chart-selector.tsx`:** Renders clickable Option Charts & answer templates inside both `workspace-tabs/questions-panel.tsx` and `portal/clarify-portal-client.tsx`.
- **`frontend/app/c/[token]/page.tsx` & `components/portal/clarify-portal-client.tsx`:** Token-scoped Client Clarification & Sign-Off portal (`List View | Step-by-Step Chatbot` toggle, confirmed context `<dl>`, Option Chart questions, optional Client Name + Sign-Off checkbox, WCAG 2.2 AA compliant).
- **`frontend/lib/export/milestone-export.ts` & `components/workspace-tabs/milestone-export-panel.tsx`:** Generates engineering tasks sequenced cleanly across 4 stages (`1. Setup & Architecture` → `2. Core Features` → `3. Constraints & Integrations` → `4. QA & Acceptance`) citing exact verified quotes (or `[Blocked: To be confirmed]`) in Markdown, CSV, pre-filled `github.com/<owner>/<repo>/issues/new?...` links, and GitHub REST API JSON.
- **`frontend/lib/scoping/highlight.ts` & `components/workbench/annotated-request-pane.tsx`:** Surgical X-Ray source annotator rendering non-overlapping segments for `'confirmed'`, `'unclear'`, `'superseded'` (with overriding-turn hover tooltips & jump-to-active navigation), and `'decoy'` (`[MASKED DECOY · <reason>]` quarantine pills).
- **`frontend/lib/scoping/iron-triangle.ts`, `expectation-audit.ts`, `components/ui/iron-triangle-meter.tsx` & `components/workbench/expectation-mirror.tsx`:** Shared multi-currency/multi-unit quantitative Scope × Time × Budget physics engine with interactive 3-mode What-If simulation (`Lean v1 MVP`, `Balanced Build`, `Phased Roadmap`), 1-click preset patching, plus Slot-by-Slot Divergence Matrix & backend decoy telemetry.
- **`frontend/lib/export/brief-export.ts`, `components/workspace-tabs/print-brief-sheet.tsx` & `export-toolbar.tsx`:** Builds assumption-free Markdown/Text exports plus the **1-Page Mutual Kickoff Scope Receipt** featuring verbatim client quotes, `Protected v1 Boundaries`, `v1 → v2` diff, Client Sign-Off, and canonical **SHA-256 Scope Integrity Fingerprint** (`computeScopeReceiptHash` / `computeScopeReceiptHashSync`).
- **`frontend/lib/scoping/scoping-templates.ts` & `components/workspace-tabs/guided-scoping-assistant.tsx`:** Provides 8 non-binding Starter Blueprints (never overwriting already-confirmed original decisions), atomic `v1` restrictions merging into `outOfScope`, cross-slot `computeDependencyAdjustments()`, live conflict evaluation (`evaluateChatbotConflicts()`), and Pre-Submit Quote Verification Previews across both `results-workspace.tsx` and `/c/[token]`.
- **`frontend/components/landing/interactive-flowchart-3d.tsx` & `interactive-hero-preview.tsx`:** GPU-accelerated CSS 3D landing showcase (`perspective`, `preserve-3d`, `prefers-reduced-motion` safe) featuring an interactive 5-stage pipeline flowchart and live Stage Inspector.
- **`frontend/components/layout/feedback-modal.tsx` & `brand-logo.tsx`:** Editorial geometric vector mark across navbar/portal/print sheets and live modal connected to `POST /api/feedback` (`xyzmishra220@gmail.com`).
- **`frontend/hooks/use-analysis-stream.ts`, `hooks/use-clarify-share.ts`, `lib/scoping/history.ts` & `components/workbench/brief-workbench.tsx`:** Encapsulates SSE streaming/cancellation/rules-only fallback and `/api/clarify` live polling/focus/revoke sync alongside `localStorage` persistence (`cachedPreviousSnapshot`, `cachedShareSession`, `404`/`410` recovery, double-submit ref locks, and inline Finding summary sync).

## Privacy, TTL & Security Boundaries

- **No permanent user database or request logging:** `/api/analyze` is stateless; server telemetry logs only non-PII enums and counters (`mode`, `complexityTier`, `domainProfile`, `preferTier`, `downgradeCount`, `confirmedDecisions`, `warningsCount`, `chunksCount`, `overridesCount`, `feasibilityCount`, `durationMs`).
- **Scoped Clarification Session Lifecycle:** Share links expose only confirmed context, open questions, protected `outOfScope` boundaries, and revision summaries (respecting client-side PII masking when enabled), expire automatically after `CLARIFY_TTL_SECONDS` (7 days default), and can be revoked instantly via `DELETE /api/clarify/:token`.
- **HTTP & CSP Hardening:** `next.config.ts` sets `Content-Security-Policy` (restricting `connect-src` to `'self'` and configured `NEXT_PUBLIC_API_URL`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, and disables `X-Powered-By`.
