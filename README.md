# BriefReady

Turn unstructured client requests — pasted chats, email threads, `.txt`, `.md`, `.eml`, `.docx`, or multi-page selectable `.pdf` files — into a **quote-verified project brief**, **10-decision readiness checklist**, **shareable Client Clarification Portal (`/c/[token]`) with Guided Option Charts**, **`v1 → v2` Scope Revision Diff**, and **quote-grounded engineering milestone exports** without silently inventing missing facts.

- **Repository:** [https://github.com/Ashish42-droid/codeastra](https://github.com/Ashish42-droid/codeastra)
- **Live Web App (Vercel):** [https://codeastra-zeta.vercel.app](https://codeastra-zeta.vercel.app)
- **Backend API (Railway):** `https://codeastra-production.up.railway.app` (`/api/health`, `/api/analyze`, `/api/clarify`)

## Core Principle: No Silent Assumptions

- Every extracted claim is labeled **`Confirmed`**, **`Unclear`**, or **`Missing`**.
- Every **`Confirmed`** or **`Unclear`** item must pass deterministic `verifyQuotes()` substring + character-offset verification against cleaned source text, pinned to its exact `{ sourceId, sourceName, pageOrSection, speaker, timestamp, localStart, localEnd }` provenance chunk. Unverified LLM claims are automatically stripped and downgraded to **`Missing`**.
- Unresolved fields stay explicitly locked as **`To be confirmed`**, and ambiguous wording (`"modern"`, `"quickly"`, `"fast"`, `"clean"`) is isolated in **Needs Clarification**.
- All Brief Markdown, plain-text, print/PDF exports carry:
  `Generated from confirmed statements only. Items marked To be confirmed need client input.`
- Every exported Engineering Milestone task cites its verified client quote and source provenance, while tasks with missing prerequisites remain explicitly marked `Blocked: To be confirmed`.

## End-to-End Round 3 Workflow

1. **Multi-Doc & Multi-Turn Thread Ingestion (up to 5 files · 24,000 chars · 30 chunks):**
   - Browser-local parsing extracts `.pdf` page-by-page (`unpdf`), `.docx` section-by-section (`fflate`), `.eml`, `.md`, and `.txt`, or parses timestamped multi-turn WhatsApp/Slack/email transcripts into structured `SourceChunk[]` provenance.
   - Optional **Redact emails and phone numbers** switch masks PII locally in your browser before leaving the client.
2. **Surgical X-Ray Source Highlighting, Override Ledger & Index-Preserving Decoy Shield:**
   - Newer messages/documents updating a scalar decision (such as revising `$3000` to `$4500` or moving a launch date) resolve cleanly via `supersededBy` in the **Chronological Override Ledger** without false contradiction penalties, while inline **`Superseded`** highlights let reviewers click straight to the active overriding turn.
   - `buildDecoyMaskedText()` creates a UTF-16 index-preserving shadow (emitting exact `decoySpans`) that quarantines fenced/inline code blocks, HTML/script tags, JS/TS declarations, and prompt-injection `"fake quote ..."` clauses with inline **`[MASKED DECOY · <reason>]`** pills before deterministic rules run (excluding chat-header send timestamps cleanly).
   - Cross-slot **Feasibility Matrix** checks (`Scope × Budget × Timeline × Content Ownership`), the **Slot-Level Expectation Mirror** (surfacing weighted Assumption Exposure % + backend decoy telemetry), and the quantitative multi-currency/multi-unit **3-Mode What-If Iron Triangle** (`Lean v1 MVP`, `Balanced Build`, `Phased Roadmap`) catch micro-budget/multi-platform mismatches and simulate safer trade-offs before sign-off.
3. **Guided Decision Option Charts, Blueprints, Chatbot & Shareable `/c/[token]` Portal:**
   - Every one of the 10 mandatory `KeyDecisionId` questions (plus vague style questions) includes a clickable **Option Chart** (3–4 unambiguous scope presets + editable fill-in template) in both **Client Questions** and the shareable `/c/[token]` Client Portal.
   - After 1st analysis when open decisions remain, a **2-Path Chooser** offers **Option 1 (Direct Scoping)** or **Option 2 (Starter Blueprints + Step-by-Step Chatbot)**, allowing clients/agencies to load 4 curated Starter Blueprints with explicit `v1` scope restrictions (`EXCLUSIONS_DRAFT_KEY`), cross-slot **Dependency Solver** hints, Pre-Submit Quote Verification Previews, and 1-click **Apply Mode Presets** before submitting to `verifyQuotes()`.
   - Clicking **Share for Client Answers** creates a token-scoped clarification session (default TTL `7 days` / `604,800s` in Upstash Redis with automatic in-memory fallback, plus an immediate **Revoke link** control) supporting both List View and **Step-by-Step Chatbot** mode alongside protected `outOfScope` boundaries.
   - Client submissions (with optional Client Name and **Scope Sign-Off** checkbox) append an immutable `[Client Clarification]` revision, re-run `verifyQuotes()`, raise the live 0–10 clarity score, and sync back to the builder via ~4s polling, `window.focus`, or **Check reply**.
4. **`v1 → v2` Scope Revision Diff, 1-Page Mutual Kickoff Scope Receipt & Quote-Grounded Milestone Export:**
   - Each re-analysis computes exact decision transitions (`Missing → Confirmed`, `Confirmed → Conflicting`, `+Δ Clarity Score`) across versions.
   - Generate a **1-Page Mutual Kickoff Scope Receipt** (`Copy Scope Receipt (.md)`, `Download Receipt (.md)`, or `@media print` A4 PDF) containing confirmed sections with verbatim client quotes, protected **Explicitly Out of Scope** boundaries, `v1 → v2` Revision Diff, Client Sign-Off Receipt, and a **SHA-256 Scope Integrity Fingerprint**.
   - Confirmed decisions unlock **Quote-Grounded Engineering Milestones** in 4 zero-auth formats (no GitHub PATs or OAuth required): GitHub Issues Markdown checklist, CSV, pre-filled `github.com/<owner>/<repo>/issues/new?...` links, and GitHub REST API JSON payload.

## Privacy & Data Flow

- **Zero user accounts, zero permanent server database, zero analytics:** Original analysis requests live only in request memory during `/api/analyze` (server telemetry logs only non-PII numeric counters) and in browser `localStorage` if saved locally under **Previous Requests** (which restores active share sessions across refreshes cleanly).
- **Scoped Clarification Links (`/c/[token]`):** Only shared clarification snapshots live in `@upstash/redis` (or process memory when Redis env vars are unset) until `CLARIFY_TTL_SECONDS` expires or **Revoke link** (`DELETE /api/clarify/:token`) deletes them immediately.
- **Deterministic vs. AI execution:** Runs 100% offline/locally in `rules-only` mode when no LLM key is configured. When one or more providers (`groq`, `openrouter`, `google`, `openai`, `anthropic`) are configured, untrusted user text is wrapped inside `<project_request>` delimiters with round-robin multi-key rotation, `429`/quota cooldown failover across `LLM_PROVIDER_ORDER`, a `25s` total timeout (`10s` per-provider cap when failing over), and automatic fallback to deterministic rules.

## Quickstart (Clone & Run Locally)

**Prerequisites:** Node.js `22+` (tested on Node `26.7.0`) and `pnpm` `11.18+`.

```bash
git clone https://github.com/Ashish42-droid/codeastra.git
cd codeastra
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) (Next.js frontend) connected to the standalone backend on [http://localhost:4000](http://localhost:4000) (`/api/health`, `/api/analyze`, `/api/clarify`). The full workflow — including multi-doc upload, decoy shield, clarification portal `/c/[token]`, `v1 → v2` diffs, and milestone export — runs immediately in **Deterministic Rules-Only** mode with zero API keys or Redis credentials.

To test the production dual-server build locally:

```bash
pnpm build
pnpm start
```

### Optional Environment Configuration

Copy `.env.example`, `backend/.env.example`, or `frontend/.env.example` to `.env.local` as needed:

```env
# Backend multi-provider / multi-model AI extraction with automatic failover (optional; omit keys for rules-only mode)
LLM_PROVIDER_ORDER=groq,openrouter,google,openai,anthropic
GROQ_API_KEY=                 # or GROQ_API_KEYS=key1,key2 for round-robin rotation
GROQ_MODEL=openai/gpt-oss-120b
# GROQ_MODELS=openai/gpt-oss-120b,openai/gpt-oss-20b
OPENROUTER_API_KEY=           # or OPENROUTER_API_KEYS=key1,key2
OPENROUTER_MODEL=openai/gpt-4o-mini
# OPENROUTER_MODELS=openai/gpt-4o-mini,google/gemini-3.5-flash-lite,meta-llama/llama-3.3-70b-instruct
# Optional direct fallbacks / legacy single-provider override:
# GEMINI_API_KEY= / OPENAI_API_KEY= / ANTHROPIC_API_KEY=
# LLM_PROVIDER=google | LLM_MODEL=gemini-3.5-flash-lite | LLM_API_KEY=

# Backend Redis store for durable rate limiting + 7-day /c/[token] sessions (optional; auto-falls back to memory)
UPSTASH_REDIS_REST_URL=
UPSTASH_REDIS_REST_TOKEN=
CLARIFY_TTL_SECONDS=604800    # default: 7 days

# CORS & Frontend wiring
FRONTEND_URL=http://localhost:3000
NEXT_PUBLIC_API_URL=http://localhost:4000
BACKEND_URL=http://localhost:4000
```

_(Note: When running backend and frontend separately, `backend/` uses `PORT` and `FRONTEND_URL` for CORS, while `frontend/` uses `NEXT_PUBLIC_API_URL` and optionally `BACKEND_URL`.)_

## Verification & Testing Commands

```bash
pnpm format:check   # Prettier formatting check
pnpm lint           # ESLint (Next.js core-web-vitals + React Hooks + TypeScript)
pnpm typecheck      # Workspace tsc --noEmit (strict, noUncheckedIndexedAccess, exactOptionalPropertyTypes)
pnpm test:unit      # Vitest unit, API, CORS, clarify store, Option Chart, resilience & 10-fixture suites
pnpm test:e2e       # Playwright production build + headless Chromium + @axe-core/playwright WCAG 2.2 AA scans
pnpm build          # Production build for both backend/ and frontend/
```

## Project Structure

```text
backend/
  api/              analyze.ts, clarify.ts, health.ts
  clarify/          store.ts (@upstash/redis + TTL + in-memory fallback)
  data/             lexicon.json (71 vague/domain/feasibility rules)
  llm/              Multi-provider Vercel AI SDK adapters (Groq, OpenRouter, Google, OpenAI, Anthropic),
                    round-robin key rotation, cooldown failover, XML-isolated prompt
  pipeline/
    ingestion/      input-guard.ts, source-chunks.ts, decoy-mask.ts
    verification/   rule-engine.ts, quote-verifier.ts, merge.ts, gap-checker.ts,
                    clarity-score.ts, revision-diff.ts
    generation/     brief-generator.ts, question-generator.ts, option-charts.ts
    constants.ts, orchestrator.ts, index.ts (barrel export)
  rate-limit/       Sliding-window 20 req/min/IP limiter (@upstash/ratelimit + memory fallback)
  schemas/          brief.ts (shared Zod schemas & TS types)
  server.ts         Zero-dependency node:http server (CORS GET/POST/DELETE/OPTIONS, SSE streaming)
frontend/
  app/              /, /c/[token], and /api/* proxy/fallback routes
  components/
    layout/         site-navbar.tsx, theme-toggle.tsx
    landing/        hero-section.tsx, interactive-hero-preview.tsx, interactive-flowchart-3d.tsx,
                    landing-sections.tsx
    workbench/      brief-workbench.tsx, request-input-panel.tsx, results-workspace.tsx,
                    annotated-request-pane.tsx, analysis-banners.tsx, analysis-progress.tsx,
                    previous-requests-panel.tsx, quality-comparison-panel.tsx
    workspace-tabs/ brief-editor-panel.tsx, checklist-panel.tsx, findings-panel.tsx,
                    questions-panel.tsx, guided-scoping-assistant.tsx, option-chart-selector.tsx,
                    milestone-export-panel.tsx, export-toolbar.tsx, print-brief-sheet.tsx
    portal/         clarify-portal-client.tsx
    ui/             status-badge.tsx, toast-banner.tsx
  hooks/            use-analysis-stream.ts, use-clarify-share.ts
  lib/
    api/            client.ts, brief-contract.ts (strict sync with backend/schemas/brief.ts)
    import/         document-import.ts (.pdf/.docx/.txt/.md/.eml), redact.ts, examples.ts
    scoping/        follow-up.ts, highlight.ts, history.ts, option-charts.ts, scoping-templates.ts
    export/         brief-export.ts, milestone-export.ts
    utils/          cn.ts
scripts/            Cross-platform workspace runners (`dev.mjs`, `start.mjs`, `generate-round3-pdf.mjs`)
tests/unit/         12 Vitest files (83 tests covering backend, frontend helpers, phase 1–3, blueprints, fixtures)
tests/e2e/          10 Playwright E2E specs + @axe-core/playwright WCAG 2.2 AA desktop/mobile/dark scans
docs/
  submissions/      BriefReady_Round3_Submission.pdf (+ Round 1–2 archives & Problem Statement.txt)
  architecture.md, decisions.md, test-log.md
DISCLOSURES.md      Third-party libraries, datasets, and AI assistance attribution
```

## Deploying Backend on Railway & Frontend on Vercel

### 1. Deploy Backend (`backend/`) to Railway

1. Create a Railway project from `Ashish42-droid/codeastra` and set **Root Directory** to **`backend`** ([backend/railway.json](backend/railway.json)) — or leave empty `/` to use root [railway.json](railway.json).
2. Configure environment variables:
   - `FRONTEND_URL=https://codeastra-zeta.vercel.app` (comma-separated allowed origins)
   - `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN` (recommended for persistent `/c/[token]` links & distributed rate limiting)
   - `CLARIFY_TTL_SECONDS=604800` (optional 7-day default)
   - Optional AI mode: `LLM_PROVIDER_ORDER`, `GROQ_API_KEY` / `GROQ_API_KEYS`, `OPENROUTER_API_KEY` / `OPENROUTER_API_KEYS` (or legacy `LLM_PROVIDER`, `LLM_MODEL`, `LLM_API_KEY`)
3. Verify `GET /api/health` returns `200 OK` and `OPTIONS` allows `GET, POST, DELETE, OPTIONS`.

### 2. Deploy Frontend (`frontend/`) to Vercel

1. Import `Ashish42-droid/codeastra` in Vercel with **Root Directory** set to **`frontend`**.
2. Configure environment variables:
   - `NEXT_PUBLIC_API_URL=https://codeastra-production.up.railway.app` (no trailing slash)
   - `BACKEND_URL=https://codeastra-production.up.railway.app` (powers fallback `/api/*` proxy routes)
3. Deploy and confirm `FRONTEND_URL` on Railway includes the live Vercel URL.

## Product Roadmap (Tier 2 Post-Hackathon Vision)

1. **Live Discovery Call Copilot ("Ask Before Hanging Up"):** Real-time transcript streaming during kickoff calls that flags unsettled decisions (`0–10` readiness meter) before the meeting ends.
2. **Agency Velocity Calibration (Historical Actuals vs. Estimates):** Optional closed-project retrospective ledger calibrating `scopePoints` weights and timeline projections from real delivery actuals.
3. **GitHub / Linear Mid-Sprint Scope-Creep Guard (Webhook):** Webhook watcher comparing newly opened issues/PRs against the signed **SHA-256 Scope Receipt** and protected `Out of Scope` boundaries.
4. **Cross-Language Client Clarification Portal:** Localized `/c/[token]` Option Charts and deterministic rule packs (Spanish, Hindi, German, French) paired with translated quote verification.

## Documentation & Submission Artifacts

- [System Architecture & Pipeline Diagram](docs/architecture.md)
- [Engineering & Trade-off Decisions](docs/decisions.md)
- [Evaluation Benchmarks & Test Log](docs/test-log.md)
- [Disclosures & Attribution](DISCLOSURES.md)
- [Round 3 Product Dossier](docs/submissions/BriefReady_Round3_Submission.pdf)

Built by **Team UnfilteredEngineers** — **Priyam Mishra** (Team Lead), **Ashish Kumar**, **Ayush Jaiswal**, and **Ayush Srivastava** (UIET, CSJM University, Kanpur — B.Tech CSE, 2026).
