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
  - When `LLM_API_KEY` (or a provider-specific key) is **not** set, BriefReady runs **100% locally** on Next.js using the deterministic rule engine (`data/lexicon.json` + regex checks) with zero external API calls.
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
app/                  Next.js App Router pages, layout, globals CSS, and /api routes
components/           Accessible split-pane UI, Radix Tabs/Switch/HoverCard, comparison & print sheet
data/lexicon.json     71 deterministic vague-term rules (why_vague, what_to_ask, category)
lib/pipeline/         10-stage pure TS pipeline (guard -> rules -> verify -> merge -> gaps -> brief/questions)
lib/llm/              Provider-agnostic Vercel AI SDK structured extraction & prompt isolation
lib/rate-limit/       20 req/min/IP sliding-window limiter (Upstash Redis + in-memory fallback)
lib/client/           Browser-side PII redaction, highlight segmenter, examples, and exports
tests/unit/           Vitest test suites + 10 varied edge-case fixtures
tests/e2e/            Playwright workflow, mobile, dark mode, print CSS, and axe accessibility specs
docs/                 architecture.md, decisions.md, and test-log.md
DISCLOSURES.md        Third-party libraries, templates, and AI assistance disclosures
```

## Deploying to Vercel

1. Push the repository to GitHub (or install Vercel CLI locally).
2. Deploy from CLI (`npx vercel --prod`) or import the repo at Vercel Dashboard.
3. Optionally configure `LLM_PROVIDER`, `LLM_MODEL`, `LLM_API_KEY`, `UPSTASH_REDIS_REST_URL`, and `UPSTASH_REDIS_REST_TOKEN` in Vercel Project Settings -> Environment Variables.
4. Confirm health check at `GET /api/health`.

## Further Documentation

- [System Architecture & Mermaid Pipeline Diagram](docs/architecture.md)
- [Engineering & Stack Decisions](docs/decisions.md)
- [10-Case Evaluation Test Log & Phase 5 Benchmarks](docs/test-log.md)
- [Disclosures & Attribution](DISCLOSURES.md)

Built by **UnfilteredEngineers** (Priyam Mishra, Ashish Kumar, Ayush Jaiswal, Ayush Srivastava) — UIET, CSJM University, Kanpur.
