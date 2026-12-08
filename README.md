# BriefReady

Turn one unstructured client project request (email, chat message, or rough note) into an editable, quote-verified project brief, readiness checklist, and prioritised list of client questions **without silently inventing missing facts**.

## Core Principle: No Silent Assumptions

- Every extracted point is labeled **`Confirmed`**, **`Unclear`**, or **`Missing`**.
- Every **`Confirmed`** or **`Unclear`** claim must cite an exact verbatim phrase from your pasted input (verified with offset mapping by `verifyQuotes`). Unverified LLM citations are automatically stripped and downgraded to **`Missing`**.
- Unresolved fields in the draft brief remain visibly marked **`To be confirmed`**, and vague phrases live in a separate **Needs Clarification** block.
- Exported Markdown, plain text, and print/PDF sheets always carry the statement:
  `Generated from confirmed statements only. Items marked To be confirmed need client input.`

## Privacy & Data Flow

- **No accounts, no server database, no analytics:** BriefReady does not store or log your pasted requests or generated briefs on any server. Any saved entries in **Previous Requests** live solely in your browser's `localStorage` (with original requests preserved apart from follow-up answers) and can be cleared anytime.
- **Radix UI & Motion:** `@radix-ui/react-tabs`, `@radix-ui/react-switch`, `@radix-ui/react-hover-card`, `@radix-ui/react-accordion`, and `motion` (`prefers-reduced-motion` aware).
- **Browser-side PII redaction:** Toggle **Redact emails and phone numbers** to mask email addresses and phone numbers locally in your browser before anything is sent to `/api/analyze`.
- **Deterministic vs. AI execution:**
  - When `LLM_API_KEY` (or a provider-specific key) is **not** set, BriefReady runs **100% locally** on Next.js using the deterministic rule engine (`backend/data/lexicon.json` + regex checks) with zero external API calls.
  - When an LLM provider key **is** configured, the sanitized request text (post optional redaction) is forwarded solely in the user turn inside `<project_request>` delimiters to that configured provider (`anthropic`, `openai`, or `google`) to extract structured requirements, and automatically falls back to deterministic rules on timeout (`10s`) or error.

## Quickstart (Local Development)

**Prerequisites:** Node.js `24+` (tested on Node `26.7.0`) and `pnpm` `11.18+`.

```bash
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000). The app works end-to-end immediately in **Deterministic Rules-Only** mode with zero API keys.

### Optional Environment Configuration

Copy `.env.example` to `.env.local` to enable AI extraction or distributed Redis rate limiting:

```env
LLM_PROVIDER=anthropic        # anthropic | openai | google
LLM_MODEL=claude-haiku-4-5    # optional model override
LLM_API_KEY=                  # provider API key (server-side only)

UPSTASH_REDIS_REST_URL=       # optional Upstash Redis for multi-instance rate limiting
UPSTASH_REDIS_REST_TOKEN=
```

## Verification & Testing Commands

```bash
pnpm format:check   # Prettier style check
pnpm lint           # ESLint (Next.js core-web-vitals + TypeScript)
pnpm typecheck      # tsc --noEmit (strict, noUncheckedIndexedAccess, exactOptionalPropertyTypes)
pnpm test:unit      # Vitest unit, resilience, API, and 10-fixture tests
pnpm test:e2e       # Playwright production build + headless Chromium + @axe-core/playwright WCAG 2.2 AA tests
pnpm build          # Next.js optimized production build
```

## Project Structure

```text
backend/              Standalone Railway-deployable Node.js/TS HTTP backend (`server.ts`, api/, llm/, pipeline/, rate-limit/, data/, railway.json)
frontend/             Standalone Vercel-deployable Next.js 16 frontend (app/, components/, lib/, styles/, next.config.ts)
scripts/              Cross-platform workspace dev/start runners (`dev.mjs`, `start.mjs`)
tests/unit/           Vitest unit, contract sync, backend HTTP/CORS/SSE, resilience, and 10-fixture suites
tests/e2e/            Playwright dual-server workflow, mobile, dark mode, print CSS, and axe accessibility specs
docs/                 architecture.md, decisions.md, and test-log.md
DISCLOSURES.md        Third-party libraries, templates, and AI assistance disclosures
```

## Deploying Backend on Railway & Frontend on Vercel

### 1. Deploy Backend (`backend/`) to Railway

1. Create a new project in Railway -> **Deploy from GitHub repo** -> select `Ashish42-droid/codeastra`.
2. In **Service Settings -> Source -> Root Directory**, set **`backend`**. Railway automatically picks up [backend/railway.json](backend/railway.json) and [backend/package.json](backend/package.json) (`npm run build` + `npm run start`, health check `/api/health`).
3. Add environment variables in Railway:
   - `LLM_PROVIDER` (`google`, `openai`, or `anthropic`)
   - `LLM_MODEL` (e.g., `gemini-3.5-flash`)
   - `LLM_API_KEY` (your provider API key)
   - `FRONTEND_URL` (your deployed Vercel origin, e.g., `https://briefready.vercel.app`)
   - Optional: `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`
4. Generate a public domain in **Settings -> Networking** (e.g., `https://briefready-backend.up.railway.app`) and confirm `GET /api/health` returns `200 OK`.

### 2. Deploy Frontend (`frontend/`) to Vercel

1. In Vercel Dashboard -> **Add New Project** -> import `Ashish42-droid/codeastra`.
2. Set **Root Directory** to **`frontend`** (Next.js framework preset).
3. Add Environment Variable:
   - `NEXT_PUBLIC_API_URL=https://briefready-backend.up.railway.app` (your Railway public URL without trailing slash — enables direct SSE streaming and configures CSP `connect-src` automatically)
   - Optional: `BACKEND_URL=https://briefready-backend.up.railway.app`
4. Deploy. Update `FRONTEND_URL` in Railway with your final `.vercel.app` URL (and custom domain if attached) so CORS restricts to your frontend origin cleanly.

## Further Documentation

- [System Architecture & Mermaid Pipeline Diagram](docs/architecture.md)
- [Engineering & Stack Decisions](docs/decisions.md)
- [10-Case Evaluation Test Log & Phase 5 Benchmarks](docs/test-log.md)
- [Disclosures & Attribution](DISCLOSURES.md)

Built by **UnfilteredEngineers** (Priyam Mishra, Ashish Kumar, Ayush Jaiswal, Ayush Srivastava) — UIET, CSJM University, Kanpur.
