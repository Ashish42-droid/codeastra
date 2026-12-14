# BriefReady Architecture

BriefReady transforms unstructured client inquiries (multi-file uploads and multi-turn chat/email transcripts) into a quote-verified project brief, 10-decision readiness checklist, guided `/c/[token]` client clarification portal, `v1 → v2` scope diff, and quote-grounded milestone plan without silently inventing requirements.

## End-to-End Pipeline, Streaming & Portal Flow

```mermaid
flowchart TD
  U["Browser UI (Next.js 16 + React 19 + Motion)"] -->|"Local parsing: .pdf (unpdf), .docx (fflate),\n.eml/.md/.txt + up to 5 files / 30 chunks"| IMP["document-import.ts"]
  IMP -->|"Optional client-side PII masking"| R["redactSensitiveInfo()"]
  R -->|"POST /api/analyze (SSE or JSON)"| RL{"Rate Limiter (20 req/min/IP)\nUpstash Redis or In-Memory"}
  RL -->|"Limit exceeded"| E429["HTTP 429 JSON error"]
  RL -->|"Allowed"| C0["1. Source Chunks & Input Guard\n24,000 chars / 30 chunks max,\nthread speaker+timestamp parser,\nlanguage & injection notices"]
  C0 -->|"Invalid input"| E400["HTTP 400 clean JSON error"]
  C0 -->|"SSE: guard -> Cleaned text"| DM["2. UTF-16 Index-Preserving Decoy Shield\nMasks fenced/inline code, HTML/XML tags,\nJS/TS code, 'fake quote' decoys & thread header timestamps"]
  DM --> S2["3. Deterministic Rule Engine\n71-entry lexicon.json + regex spans\n(money, dates, counts, platforms, ownership)"]
  S2 -->|"SSE: rules + vagueTerms"| S3{"4. Optional LLM Extraction\nVercel AI SDK generateText + Output.object\nMulti-provider failover (25s total / 10s cap)"}
  S3 -->|"API key missing / timeout / error"| FB["Automatic Rules-Only Fallback"]
  S3 -->|"Candidate items"| S4["5. Provenance-Pinned Quote Verifier\nCase/whitespace/smart-quote normalization,\nglobalStart/End + localStart/End offset pin,\ndowngrades unverified claims -> Missing"]
  FB --> OV
  S4 --> OV["6. Chronological Override Ledger\nSupersedes older conflicting scalar values\nwith newer turn/chunk (supersededBy)"]
  OV --> S5["7. Gap Checker & Feasibility Matrix\n10 Key Decisions + 5 cross-slot rules\n(Scope x Budget x Timeline x Ownership)"]
  S5 -->|"SSE: gaps"| S6["8. Brief, Option Charts & Revision Diff\n9 brief sections ('To be confirmed' fallback),\n10-decision Option Charts, v1->v2 diff"]
  S6 -->|"SSE: brief -> result"| OUT["Verified AnalyzeResponse\n-> Two-Pane Workspace + Milestone Export"]

  OUT -->|"POST /api/clarify"| PORTAL["Clarify Store (@upstash/redis / Memory)\n7-day TTL (604,800s) + DELETE revoke"]
  PORTAL -->|"GET /c/[token]"| CUI["Client Clarification Portal (/c/[token])\nConfirmed Context + Option Charts + Sign-Off"]
  CUI -->|"POST /api/clarify/:token/submit"| PORTAL
  PORTAL -->|"Automatic pipeline re-run + v1->v2 diff\n(4s poll + window.focus + Check reply)"| OUT
```

## Module Responsibilities (`backend/` & `frontend/`)

### Backend (`backend/` — Railway `node:http`)

- **`backend/server.ts` & `backend/railway.json`:** Standalone HTTP server listening on `0.0.0.0:${PORT:-4000}` with wildcard/configured CORS (`GET, POST, DELETE, OPTIONS` via `FRONTEND_URL`), `128 KB` body cap, graceful shutdown, `GET /api/health`, `POST /api/analyze` (SSE + JSON), `/api/clarify` endpoints, and `POST /api/feedback`.
- **`backend/schemas/brief.ts`:** Shared Zod schemas and TypeScript contracts (`SourceChunk`, `VerifiedItem`, `ChronologicalOverride`, `FeasibilityWarning`, `ScopeRevisionDiff`, `OptionChartSpec`, `ClarifySessionPublic`, `FeedbackRequest`/`FeedbackResponse`, `MAX_INPUT_CHARS = 24_000`, `MAX_IMPORT_FILES = 5`, `MAX_SOURCE_CHUNKS = 30`).
- **`backend/pipeline/ingestion/source-chunks.ts`:** Parses multi-turn WhatsApp/Slack/email headers (`speaker` + `timestamp`), normalizes multi-doc `SourceChunk[]` offsets, pins `sourceId`/`pageOrSection`/`localStart`/`localEnd` on every `VerifiedItem`, and runs `resolveChronologicalOverrides()` so newer turns cleanly supersede earlier scalar dates/budgets/page counts.
- **`backend/pipeline/ingestion/decoy-mask.ts`:** Generates a length-exact UTF-16 shadow (`text.split('')`) replacing fenced/inline code, `/* ... */` comments, script/HTML/XML tags, `>` quoted email replies, explicitly ignored sections, JS/TS declarations, SQL/JSON/YAML config blocks, `"fake quote ..."` prompt-injection clauses, and line-start chat header timestamps before deterministic rule extraction runs, while emitting exact `maskedSpans` (`decoySpans`) for Surgical X-Ray UI rendering (excluding header send timestamps).
- **`backend/pipeline/ingestion/input-guard.ts`:** Enforces `24,000`-char and `30`-chunk limits, strips control characters, emits script-specific non-English notices, prompt-injection warnings, and source-code notices.
- **`backend/pipeline/verification/rule-engine.ts` + `backend/data/lexicon.json`:** Extracts money (including `$`, `€`, `£`, `₹`, and `K`/`Lakh`/`Cr` formats), page counts, dates (including relative `within N weeks/months`), platforms, content ownership, verbatim negative-boundary exclusions (`extractNegativeBoundaryFindings` -> `outOfScope`), and 71 vague/domain lexicon entries with `occurrenceCount` deduplication.
- **`backend/llm/classifier.ts`, `provider.ts`, `prompt.ts`, `extract.ts`:** Deterministic request classifier (`complexityTier`, `domainProfile`, `preferTier`) feeding complexity-aware model routing, adaptive prompts, multi-provider Vercel AI SDK (`groq`, `openrouter`, `google`, `openai`, `anthropic`) failover with round-robin multi-key rotation, and escaped `<project_request>` delimiter isolation solely in the user message turn.
- **`backend/pipeline/verification/quote-verifier.ts`:** Enforces **No Silent Assumptions** — verifies every `Confirmed` and `Unclear` quote verbatim against cleaned source text with offset pinning; strips unverified quotes and downgrades them to `Missing`.
- **`backend/pipeline/verification/gap-checker.ts`:** Evaluates all 10 mandatory key decisions, flags genuine same-turn/unresolved contradictions, and applies 5 deterministic cross-slot feasibility rules (`Scope × Budget × Timeline × Content Ownership`).
- **`backend/pipeline/generation/option-charts.ts`:** Generates clickable 3–4 option presets + customizable fill-in templates per `KeyDecisionId` and vague-term category, ensuring clients submit clear phrases that pass `verifyQuotes()`.
- **`backend/pipeline/verification/revision-diff.ts`:** Computes immutable `v1 → v2` deltas (`fromVersion`, `toVersion`, `clarityDelta`, `transitions`, `newFeasibilityFlags`, `resolvedQuestions`, `contradictionNotes`).
- **`backend/pipeline/orchestrator.ts`, `index.ts` & `backend/api/analyze.ts`:** Coordinates all stages cleanly (`guard -> rules -> llm -> verify -> gaps -> brief -> result`) over SSE or JSON, emitting only sanitized numeric telemetry to logs.
- **`backend/clarify/store.ts` & `backend/api/clarify.ts`:** Manages `/api/clarify`, `/api/clarify/:token`, `/api/clarify/:token/submit`, and `DELETE /api/clarify/:token` (`MAX_CLARIFY_BODY_BYTES = 384 KB` to support full 24,000-char / 30-chunk snapshots) with per-token concurrency lock (`withClarifyTokenLock`), `409` duplicate submission guard, `@upstash/redis` persistence (`CLARIFY_TTL_SECONDS = 604800`), and automatic in-memory fallback.
- **`backend/api/feedback.ts` & `frontend/app/api/feedback/route.ts`:** Server-locked recipient feedback intake (`FEEDBACK_TO_EMAIL`, default `xyzmishra220@gmail.com`) with `16 KB` cap, Zod validation, CR/LF header sanitization, optional Resend delivery (`email`), and honest `mailto-fallback` + Next.js server fallback.
- **`backend/rate-limit/index.ts`:** Sliding-window `20 req/min/IP` rate limiter with Upstash Redis + in-memory fallback across `/api/analyze`, `/api/clarify`, `/api/clarify/:token/submit`, and `/api/feedback`.

### Frontend (`frontend/` — Vercel Next.js 16 App Router)

- **`frontend/lib/api/brief-contract.ts` & `client.ts`:** Strictly synced standalone TypeScript mirror of `backend/schemas/brief.ts` (parity verified by unit tests) plus API endpoint normalization & failure diagnostics.
- **`frontend/lib/import/document-import.ts` & `redact.ts`:** Browser-local multi-file extractor supporting up to 5 files (`.txt`, `.md`, `.eml`, `.docx` via `fflate`, selectable `.pdf` via `unpdf`) with page/section chunking, empty/corrupt/scanned-PDF guards, and optional client-side email/phone PII masking.
- **`frontend/lib/scoping/option-charts.ts` & `components/workspace-tabs/option-chart-selector.tsx`:** Renders clickable Option Charts & answer templates inside both `workspace-tabs/questions-panel.tsx` and `portal/clarify-portal-client.tsx`.
- **`frontend/app/c/[token]/page.tsx` & `components/portal/clarify-portal-client.tsx`:** Token-scoped Client Clarification & Sign-Off portal (confirmed context `<dl>`, prioritized Option Chart questions, optional Client Name + Sign-Off checkbox, WCAG 2.2 AA compliant).
- **`frontend/lib/export/milestone-export.ts` & `components/workspace-tabs/milestone-export-panel.tsx`:** Generates milestone-grouped engineering tasks (`M1`–`M4`) citing exact verified client quotes and source provenance in Markdown, CSV, pre-filled `github.com/<owner>/<repo>/issues/new?...` links, and GitHub REST API JSON.
- **`frontend/lib/scoping/highlight.ts` & `components/workbench/annotated-request-pane.tsx`:** Surgical X-Ray source annotator rendering non-overlapping segments for `'confirmed'`, `'unclear'`, `'superseded'` (with overriding-turn hover tooltips & jump-to-active navigation), and `'decoy'` (`[MASKED DECOY · <reason>]` quarantine pills).
- **`frontend/lib/scoping/iron-triangle.ts`, `expectation-audit.ts`, `components/ui/iron-triangle-meter.tsx` & `components/workbench/expectation-mirror.tsx`:** Multi-currency/multi-unit quantitative Scope × Time × Budget physics engine with interactive 3-mode What-If simulation (`Lean v1 MVP`, `Balanced Build`, `Phased Roadmap`), 1-click preset patching, plus Slot-by-Slot Divergence Matrix & backend decoy telemetry.
- **`frontend/lib/export/brief-export.ts`, `components/workspace-tabs/print-brief-sheet.tsx` & `export-toolbar.tsx`:** Builds assumption-free Markdown/Text exports plus the **1-Page Mutual Kickoff Scope Receipt** featuring verbatim client quotes, `Protected v1 Boundaries`, `v1 → v2` diff, Client Sign-Off, and a verifiable **SHA-256 Scope Integrity Fingerprint** (`computeScopeReceiptHash` / `computeScopeReceiptHashSync`).
- **`frontend/lib/scoping/scoping-templates.ts` & `components/workspace-tabs/guided-scoping-assistant.tsx`:** Provides 4 non-binding Starter Blueprints (never overwriting already-confirmed original decisions), atomic `v1` restrictions merging into `outOfScope`, cross-slot `computeDependencyAdjustments()`, live conflict evaluation (`evaluateChatbotConflicts()`), and Pre-Submit Quote Verification Previews across both `results-workspace.tsx` and `/c/[token]`.
- **`frontend/components/landing/interactive-flowchart-3d.tsx` & `interactive-hero-preview.tsx`:** GPU-accelerated CSS 3D landing showcase (`perspective`, `preserve-3d`, `prefers-reduced-motion` safe) featuring an interactive 5-stage pipeline flowchart and live Stage Inspector.
- **`frontend/hooks/use-analysis-stream.ts`, `hooks/use-clarify-share.ts`, `lib/scoping/history.ts` & `components/workbench/brief-workbench.tsx`:** Encapsulates SSE streaming/cancellation/rules-only fallback and `/api/clarify` live polling/focus/revoke sync alongside `localStorage` persistence (`cachedPreviousSnapshot`, `cachedShareSession`, `404`/`410` recovery, double-submit ref locks, and inline Finding summary sync into `editableState`).

## Privacy, TTL & Security Boundaries

- **No permanent user database or request logging:** `/api/analyze` is stateless; server logs emit numeric counters only (`mode`, `downgradeCount`, `confirmedDecisions`, `warningsCount`, `chunksCount`, `overridesCount`, `feasibilityCount`, `durationMs`).
- **Scoped Clarification Session Lifecycle:** Share links expose only confirmed context, open questions, and revision summaries (never unredacted source files outside analyzed text when PII redaction was enabled), expire automatically after `CLARIFY_TTL_SECONDS` (7 days default), and can be revoked instantly via `DELETE /api/clarify/:token`.
- **HTTP & CSP Hardening:** `next.config.ts` sets `Content-Security-Policy` (restricting `connect-src` to `'self'` and configured `NEXT_PUBLIC_API_URL`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, and disables `X-Powered-By`.
