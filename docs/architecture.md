# BriefReady Architecture

BriefReady converts one unstructured client project request into a verified, assumption-free project brief, 10-decision readiness checklist, and prioritised client questions list without storing user text on a server database or inventing missing facts.

## End-to-End Pipeline, Streaming & Security Flow

```mermaid
flowchart TD
  U["Browser UI (Next.js App Router + Motion)"] -->|"Optional local email/phone masking"| R["redactSensitiveInfo()"]
  R -->|"POST /api/analyze (SSE or JSON)"| RL{"Rate Limiter (20 req/min/IP)\nUpstash Redis or In-Memory"}
  RL -->|"Limit exceeded"| E429["HTTP 429 JSON error"]
  RL -->|"Allowed"| S1["1. Scanning Wording (Input Guard)\ntrim, <=6000 chars, strip control chars,\nlanguage, code & injection warnings"]
  S1 -->|"Invalid input"| E400["HTTP 400 clean JSON error"]
  S1 -->|"SSE: guard -> Cleaned text"| S2["2. Deterministic Rule Engine\n71-entry lexicon.json + regex spans\n(dates, money, counts, URLs, roles)"]
  S2 -->|"SSE: rules + vagueTerms"| S3{"3. Extracting Requirements (LLM)\nVercel AI SDK generateText + Output.object\n25s timeout + 1 JSON retry"}
  S3 -->|"API key missing, timeout, or invalid JSON"| FB["Automatic Rules-Only Fallback\n(adds transparent mode banner)"]
  S3 -->|"Candidate items"| S4["4. Checking Evidence Quotes\nNormalizes case, whitespace & smart quotes;\nmaps exact ORIGINAL string offsets;\ndowngrades unverified claims to Missing"]
  FB --> S5
  S4 --> S5["5. Identifying Missing Decisions\nMerge verified claims & rule flags,\n10 mandatory key decisions, contradiction\n& multi-deliverable checks"]
  S5 -->|"SSE: gaps"| S6["6. Building Project Brief\nConfirmed items only; unresolved = 'To be confirmed';\nUnclear items isolated; <=8 prioritised questions"]
  S6 -->|"SSE: brief -> result (JSON)"| OUT["Verified AnalyzeResponse -> Two-Pane Workspace\n(Project Brief / Checklist / Client Questions / Analysis)"]
```

## Module Responsibilities (`backend/` & `frontend/`)

- **`backend/server.ts` & `backend/railway.json`:** Standalone `node:http` server listening on `0.0.0.0:${PORT:-4000}` for Railway with CORS (`FRONTEND_URL`), graceful shutdown, `GET /api/health`, and streaming SSE/JSON `POST /api/analyze`.
- **`backend/schemas/brief.ts`:** Shared Zod schemas and TypeScript data contracts for API requests/responses and pipeline outputs.
- **`backend/pipeline/input-guard.ts`:** Enforces payload hygiene, script/language detection, prompt-injection notices, and source-code notices.
- **`backend/pipeline/rule-engine.ts` + `backend/data/lexicon.json`:** Runs deterministic pattern extraction and consolidates identical repeated phrases with `occurrenceCount` while keeping original character offsets.
- **`backend/llm/provider.ts`, `prompt.ts`, `extract.ts`:** Supports Anthropic, OpenAI, and Google models via environment config only; wraps user input inside escaped `<project_request>` delimiters solely in the user message turn.
- **`backend/pipeline/quote-verifier.ts`:** Enforces the core **"no silent assumptions"** contract. Every `Confirmed` or `Unclear` quote must exist verbatim (up to whitespace, case, smart quotes, and dashes) in the cleaned source text; unverified quotes are stripped (`quote: null`) and downgraded to `Missing` with `downgradeCount` tracked numerically.
- **`backend/pipeline/gap-checker.ts`:** Tracks 10 mandatory key decisions, downgrades conflicting timelines/budgets from `Confirmed` to `Unclear`, and detects multi-deliverable scope bundles.
- **`backend/pipeline/orchestrator.ts` & `backend/api/analyze.ts`:** Streams 5 verified progress stages plus final payload over Server-Sent Events (`guard` -> `rules` -> `llm` -> `verify` -> `gaps` -> `brief` -> `result`) so progress aligns strictly with real backend execution and unverified LLM text never flashes in the UI.
- **`backend/rate-limit/index.ts`:** Sliding-window `20 req/min/IP` rate limiter with Upstash Redis + in-memory fallback.
- **`frontend/app/*`, `frontend/lib/*`, `frontend/components/*`:** Standalone Vercel-deployable Next.js 16 frontend (`next.config.ts` dynamically appends `NEXT_PUBLIC_API_URL` origin to CSP `connect-src` and supports optional `BACKEND_URL` rewrites). Projects verified `AnalyzeResponse` into 9 editable Project Brief sections (`Project Overview` through `Acceptance Criteria`), 10-decision readiness checklist items with evidence citations, editable prioritised Client Questions (with `[Follow-up Answers]` re-analysis), browser-side PII masking, local `Previous Requests` history, and bidirectional `Original Request` <-> `Analysis` quote linking.

## Privacy & Security Boundaries

- **No database, no auth, no analytics:** Requests live only in request memory during processing and browser `localStorage` if saved locally in Previous Requests (which can be cleared anytime).
- **No request-body or quote logging:** Console telemetry emits only `{ mode, downgradeCount, confirmedDecisions, warningsCount, durationMs }`.
- **Browser-side PII redaction:** When enabled, `frontend/lib/redact.ts` masks emails and phone numbers locally before `fetch('/api/analyze')`.
- **HTTP security headers:** `next.config.ts` applies `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, and disables `X-Powered-By`.
