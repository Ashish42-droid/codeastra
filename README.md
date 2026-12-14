# BriefReady

Turn messy client messages — pasted WhatsApp/Slack chats, email threads, `.txt`, `.md`, `.eml`, `.docx`, or selectable `.pdf` files — into a **quote-verified project brief**, **10-decision readiness checklist**, **shareable `/c/[token]` Client Portal with Guided Option Charts**, **`v1 → v2` Scope Revision Diff**, **1-Page Mutual Kickoff Scope Receipt (SHA-256)**, and **quote-grounded engineering milestones** without silently inventing missing facts.

- **Live Web App (Vercel):** [https://codeastra-zeta.vercel.app](https://codeastra-zeta.vercel.app)
- **Backend API (Railway):** [https://codeastra-production.up.railway.app/api/health](https://codeastra-production.up.railway.app/api/health) (`/api/analyze`, `/api/clarify`, `/api/feedback`)
- **Source Repository:** [https://github.com/Ashish42-droid/codeastra](https://github.com/Ashish42-droid/codeastra)

---

## Run in 2 Minutes (Zero API Keys Required)

Even if you have never set up a cloud database or AI key before, BriefReady runs **100% locally in Instant Rules-Only Mode**:

1. **Prerequisites:** Install [Node.js 22+](https://nodejs.org/) and `pnpm` (if missing, run `npm install -g pnpm`).
2. **Clone & install:**
   ```bash
   git clone https://github.com/Ashish42-droid/codeastra.git
   cd codeastra
   pnpm install
   ```
3. **Start locally:**
   ```bash
   pnpm dev
   ```
   Open **[http://localhost:3000](http://localhost:3000)** (Next.js frontend connected to the standalone backend on `http://localhost:4000`). Everything — multi-doc upload, Surgical X-Ray, Decoy Shield, `/c/[token]` client portal, blueprints/chatbot, Iron Triangle simulator, and GitHub milestone exports — works immediately with **zero external keys**.

To test the production build locally:

```bash
pnpm build && pnpm start
```

### Optional Cloud AI, Redis & Feedback Configuration (`.env.local`)

Copy `.env.example`, `backend/.env.example`, or `frontend/.env.example` into `.env.local` only if you want live multi-provider AI extraction, persistent 7-day Redis share links, or direct email delivery for issue reports:

```env
# Optional LLM extraction (omit all keys to run deterministic rules-only offline)
LLM_API_KEY=                    # Auto-infers Google / OpenAI / Anthropic from key prefix
OPENROUTER_API_KEY=             # OpenRouter multi-model pool
GROQ_API_KEY=                   # Fast Groq pool (e.g. openai/gpt-oss-120b, llama-3.1-8b-instant)
# Optional routing overrides:
# LLM_PROVIDER_ORDER=groq,openrouter,google,openai,anthropic
# LLM_PROVIDER=google | LLM_MODEL=gemini-3.5-flash-lite

# Optional Upstash Redis (persistent /c/[token] portals + distributed rate limits; auto-falls back to memory)
UPSTASH_REDIS_REST_URL=
UPSTASH_REDIS_REST_TOKEN=
CLARIFY_TTL_SECONDS=604800      # 7-day default share link TTL

# Optional Issue/Feedback Email Routing (falls back cleanly to verified mailto: URL when unset)
RESEND_API_KEY=
FEEDBACK_TO_EMAIL=xyzmishra220@gmail.com

# Deployment URLs
FRONTEND_URL=http://localhost:3000
NEXT_PUBLIC_API_URL=http://localhost:4000
BACKEND_URL=http://localhost:4000
```

---

## Core Principle: No Silent Assumptions

- Every extracted requirement is labeled **`Confirmed`**, **`Unclear`**, or **`Missing`**.
- Every **`Confirmed`** or **`Unclear`** item MUST pass deterministic `verifyQuotes()` verbatim substring + offset verification against cleaned source text, pinned to its exact `{ sourceId, sourceName, pageOrSection, speaker, timestamp, localStart, localEnd }` chunk. Any unverified LLM claim is automatically downgraded to **`Missing`**.
- Unresolved brief fields stay visually and structurally locked as **`To be confirmed`** (**Sealed Blueprint Slots**), while subjective words (`"modern"`, `"quickly"`, `"simple"`, `"ASAP"`) stay isolated in **Needs Clarification**.
- All exported Brief Markdown, plain text, and print/PDF receipts carry the guarantee:
  `Generated from confirmed statements only. Items marked To be confirmed need client input.`
- Every exported engineering task cites its verified client quote + provenance (or explicitly reads `Blocked: To be confirmed`).

---

## System Architecture & Pipeline (`Pre-LLM Classifier → Quote Gate → Portal`)

BriefReady uses a split deployment architecture: **`frontend/`** (Next.js 16 + React 19 on Vercel) and **`backend/`** (standalone zero-Next `node:http` + SSE server on Railway), backed optionally by **`@upstash/redis`** for 7-day `/c/[token]` sessions and sliding-window rate limiting.

```mermaid
flowchart LR
  UI["Browser Intake (Next.js 16)<br/>5 files / 24k chars / PII mask"] --> API["Railway node:http + SSE<br/>20 req/min/IP Limiter"]
  API --> CH["1. Source Chunks & Decoy Shield<br/>UTF-16 index-exact mask + headers"]
  CH --> CLS["2. Deterministic Pre-LLM Classifier<br/>trivial-vague | standard | complex-adversarial"]
  CLS --> LLM["3. Adaptive Model Routing + Prompts<br/>Groq / OpenRouter / Gemini / OpenAI / Claude<br/>(or 100% offline Rules Fallback)"]
  LLM --> GATE["4. verifyQuotes() & Override Ledger<br/>Exact offset pin + supersededBy + Retry"]
  GATE --> GAP["5. Feasibility Matrix + Option Charts<br/>v1 -> v2 Diff + Milestones + Scope Receipt"]
  GAP <--> REDIS["/c/[token] Client Portal<br/>Upstash Redis 7d TTL / Memory + 4s Sync"]
```

---

## Complete Feature & Innovation Inventory

### Committed Round 2 → Round 3 Improvements

1. **Multi-Doc & Multi-Turn Thread Provenance (`source-chunks.ts`, `document-import.ts`):**
   - Browser-local ingestion for up to **5 files** (`.pdf` page-by-page via `unpdf`, `.docx` section-by-section via `fflate`, `.eml`, `.md`, `.txt`; `24,000` chars / `30` chunks max) plus WhatsApp/Slack/email turn parsing (`speaker` + `timestamp`), client-side email/phone PII redaction, clickable citation chips, and a **Chronological Override Ledger** resolving newer scalar updates cleanly via `supersededBy`.
2. **UTF-16 Decoy Shield, Feasibility Matrix & `v1 → v2` Scope Revision Diff (`decoy-mask.ts`, `gap-checker.ts`, `revision-diff.ts`):**
   - Same-length `text.split('')` shadow masking neutralizes fenced/inline code, HTML/XML/SQL/YAML/JS/TS snippets, email `>` quoted replies, `fake quote` injections, and chat header timestamps without shifting offsets — dropping `06-prompt-injection` offline extraction from `2/10` to **`0/10`**.
   - 5 cross-slot feasibility rules detect impossible `Scope × Budget × Timeline × Content Ownership` bundles across USD, EUR, GBP, and INR (`50K`, `Lakhs`, `L`, `Cr`), while `revision-diff.ts` logs `Missing → Confirmed` transitions and score deltas (`+Δ`) across revisions.
3. **Shareable `/c/[token]` Client Portal, Option Charts & Quote-Grounded Milestone Exports (`clarify.ts`, `option-charts.ts`, `milestone-export.ts`):**
   - 7-day TTL token-scoped clarification links (`@upstash/redis` + memory fallback + immediate `DELETE` revoke, optional Client Name & Sign-Off checkbox, ~4s polling + `window.focus` sync).
   - **59 clickable Option Chart presets** (`5–6` per decision slot across all 10 `KeyDecisionId` slots + style choices) alongside zero-PAT Milestone exports (GitHub Markdown, CSV, pre-filled `github.com/<owner>/<repo>/issues/new` links, and REST API JSON).

### Additional Core Engineering & Product Upgrades

- **Pre-LLM Request Classifier, Complexity-Aware Routing & Adaptive Tuning (`backend/llm/classifier.ts`, `provider.ts`, `prompt.ts`, `extract.ts`, `orchestrator.ts`):**
  - Classifies every cleaned input deterministically into `trivial-vague` (`fast` tier, `900` tokens, `8s`), `standard` (`balanced` tier, `1800` tokens, `15s`), or `complex-adversarial` (`reasoning` tier, `2800` tokens, `15s`) across `LLM_API_KEY`, `OPENROUTER_API_KEY`, and `GROQ_API_KEY`.
  - Strips negative exclusions (`"no mobile app"`) before resolving `domainProfile` (`marketing-site`, `saas-webapp`, `ecommerce`, `mobile-app`, `booking-service`, `general`).
  - Injects signal-specific rules (`MULTI-TURN`, `DECOY SHIELD`, `INDIAN CURRENCY`, `HINGLISH/MULTILINGUAL`, `NEGATIVE BOUNDARIES`) + compact few-shot calibration (`trivial-vague` prompts stay ultra-lean), fixes `temperature: 0`, `topP: 1`, and performs up to **1 paraphrase-repair retry** on `complex-adversarial` runs when `downgradeCount >= 3`.
- **Post-Analysis 2-Path Chooser, 8 Starter Blueprints & Step-by-Step Chatbot (`scoping-templates.ts`, `guided-scoping-assistant.tsx`):**
  - Guides non-technical users and `/c/[token]` clients through unsettled decisions step-by-step with live conflict detection, dependency hints, Pre-Submit Quote Verification previews, and 8 Blueprints (`Marketing Website`, `SaaS MVP`, `E-Commerce`, `Booking Portal`, `Portfolio`, `Mobile MVP`, `Internal Ops Portal`, `Course/Event Launch`) whose explicit `v1` restrictions never overwrite confirmed decisions.
- **Expectation Mirror, Quantitative 3-Mode Iron Triangle & Sealed Slots (`expectation-mirror.tsx`, `iron-triangle.ts`, `brief-editor-panel.tsx`):**
  - Slot-level Divergence Matrix with Assumption Exposure `%` + live backend decoy telemetry; multi-currency Scope × Time × Budget physics engine with `Lean v1 MVP`, `Balanced Build`, and `Phased Roadmap` simulation; **Sealed Architectural Slots** (`To be confirmed`) + **Protected Out-of-Scope Shield**.
- **Surgical X-Ray & 1-Page SHA-256 Mutual Kickoff Scope Receipt (`annotated-request-pane.tsx`, `print-brief-sheet.tsx`, `brief-export.ts`):**
  - Inline `'confirmed'`, `'unclear'`, `'superseded'` (click-to-jump), and `[MASKED DECOY · <reason>]` quarantine annotations, plus printable A4 / `.md` Scope Receipts stamped with a canonical **SHA-256 Integrity Fingerprint**.
- **3D Interactive Flowchart, Anti-AI Editorial Palette, Custom Brand Logo & Issue Listener (`interactive-flowchart-3d.tsx`, `brand-logo.tsx`, `backend/api/feedback.ts`):**
  - Lightweight GPU CSS 3D 5-node pipeline inspector (`prefers-reduced-motion` safe), Architectural Paper Light / Carbon Studio Dark WCAG 2.2 AA theme, bespoke vector mark, and `POST /api/feedback` routing bug/UX reports straight to `xyzmishra220@gmail.com`.

---

## Verification & Testing Commands

```bash
pnpm format:check   # Prettier check
pnpm lint           # ESLint (Next.js core-web-vitals + React Hooks + TypeScript)
pnpm typecheck      # Strict tsc --noEmit (backend, frontend, root)
pnpm build          # Production build for backend/ and frontend/
pnpm test:unit      # 13 Vitest suites (95 unit, API, classifier, decoy & benchmark tests)
pnpm test:e2e       # 10 Playwright Chromium E2E specs + @axe-core/playwright WCAG 2.2 AA audits
```

---

## Project Structure

```text
backend/
  api/              analyze.ts, clarify.ts, feedback.ts, health.ts
  clarify/          store.ts (@upstash/redis 7-day TTL + in-memory lock & fallback)
  data/             lexicon.json (71 vague/domain/feasibility rules)
  llm/              classifier.ts, provider.ts (Groq/OpenRouter/Google/OpenAI/Anthropic),
                    prompt.ts, extract.ts, index.ts
  pipeline/
    ingestion/      input-guard.ts, source-chunks.ts, decoy-mask.ts
    verification/   rule-engine.ts, quote-verifier.ts, merge.ts, gap-checker.ts,
                    clarity-score.ts, revision-diff.ts
    generation/     brief-generator.ts, question-generator.ts, option-charts.ts (59 presets)
    constants.ts, orchestrator.ts, index.ts
  rate-limit/       Sliding-window 20 req/min/IP (@upstash/ratelimit + memory fallback)
  schemas/          brief.ts (shared Zod schemas & TS types)
  server.ts         Standalone node:http server (CORS GET/POST/DELETE/OPTIONS, SSE)
frontend/
  app/              /, /c/[token], /icon.svg, and /api/* proxy/fallback routes
  components/       layout/, landing/ (3D hero + 5-node 3D flowchart), workbench/,
                    workspace-tabs/ (Brief, Checklist, Findings, Questions, Chatbot, Milestones, Receipt),
                    portal/ (clarify-portal-client.tsx), ui/
  hooks/            use-analysis-stream.ts, use-clarify-share.ts
  lib/              api/, import/, scoping/, export/, utils/
scripts/            dev.mjs, start.mjs, generate-round3-pdf.mjs
tests/unit/         13 Vitest suites (95 tests passing)
tests/e2e/          10 Playwright E2E + Axe WCAG 2.2 AA specs passing
docs/               architecture.md, decisions.md, test-log.md, submissions/BriefReady_Round3_Submission.pdf
DISCLOSURES.md      Open-source dependencies & AI coding disclosures
```

---

## Product Roadmap (5-Step & 3-Month Plan)

- **Month 1 — Production Hardening & Reliability:** Enable persistent Upstash Redis on Railway, Resend production email delivery, optional OCR microservice integration for scanned PDFs, and automated canary replay tests.
- **Month 2 — Live Discovery Call Copilot & Agency Calibration:** Real-time transcript ingestion during client kickoff calls ("Ask Before Hanging Up" 0–10 live clarity gauge) + opt-in retrospective velocity calibration for `scopePoints` weights.
- **Month 3 — Mid-Sprint Scope Guard & Localized Portals:** GitHub/Linear webhook checks flagging unapproved scope against the **SHA-256 Scope Receipt** + localized `/c/[token]` Option Charts (Hindi, Spanish, German, French).
- **Longer-Term Steps 4–5:** Multi-seat agency workspace RBAC & signed e-signature audit trails, plus CRM/contract handoff templates directly tied to verified client quotes.

---

## Documentation & Submission Artifacts

- [System Architecture & Pipeline Diagram](docs/architecture.md)
- [Engineering & Trade-off Decisions](docs/decisions.md)
- [Evaluation Benchmarks & Test Log](docs/test-log.md)
- [Disclosures & Attribution](DISCLOSURES.md)
- [Round 3 Product Dossier (PDF)](docs/submissions/BriefReady_Round3_Submission.pdf)

Built by **Team UnfilteredEngineers** — **Priyam Mishra** (Team Lead), **Ashish Kumar**, **Ayush Jaiswal**, and **Ayush Srivastava** (UIET, CSJM University, Kanpur — B.Tech CSE, 2026).
