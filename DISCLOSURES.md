# Disclosures & Attribution (Submission Integrity)

Per competition General Rules 5-7 and Submission Integrity guidelines, this file records all external libraries, templates, and AI coding assistance used in **BriefReady** (Team `UnfilteredEngineers`, UIET, CSJM University, Kanpur).

## 1. Open-Source Libraries & Tooling (Phases 1–5)

- **Next.js (`16.5.1`)**, **React (`19.3.1`)**, **React DOM (`19.3.1`)** — MIT License (application framework & UI runtime)
- **Tailwind CSS (`4.3.5`)**, **@tailwindcss/postcss (`4.3.5`)** — MIT License (CSS styling)
- **Radix UI Primitives (`@radix-ui/react-tabs@1.2.4`, `@radix-ui/react-switch@1.4.4`, `@radix-ui/react-hover-card@1.2.4`, `@radix-ui/react-accordion@1.3.4`)**, **clsx (`2.1.1`)**, **tailwind-merge (`3.7.3`)** — MIT License (accessible UI primitives & styling helpers)
- **Motion (`motion@15.0.2`)** — MIT License (hardware-accelerated UI animations respecting `prefers-reduced-motion`)
- **Zod (`4.6.7`)** — MIT License (runtime schema validation)
- **Lucide React (`1.89.0`)** — ISC License (icons)
- **fflate (`0.8.4`)**, **unpdf (`3.0.0`)** — MIT License (browser-local `.docx` ZIP/XML and selectable `.pdf` text extraction)
- **Vercel AI SDK (`ai@7.1.1`)**, **@ai-sdk/anthropic (`4.0.115`)**, **@ai-sdk/openai (`4.0.130`)**, **@ai-sdk/google (`4.0.133`)** — Apache-2.0 License (provider-agnostic structured extraction across Groq, OpenRouter OpenAI-compatible endpoints, Google Gemini, OpenAI, and Anthropic)
- **@upstash/ratelimit (`2.2.4`)**, **@upstash/redis (`1.41.1`)** — MIT License (sliding-window rate limiting and 7-day `/c/[token]` clarification session persistence with automatic in-memory fallback)
- **Resend REST API (`https://api.resend.com/emails`)** — Optional transactional email transport in `POST /api/feedback` when `RESEND_API_KEY` is configured (with `mailto:` fallback when unset)
- **TypeScript (`6.0.3`)**, **ESLint (`9.39.5`)**, **eslint-config-next (`16.5.1`)**, **Prettier (`3.10.2`)** — Apache-2.0 / MIT Licenses (static typing & formatting)
- **Vitest (`5.1.2`)**, **@vitest/coverage-v8 (`5.1.2`)**, **@playwright/test (`1.65.2`)**, **Playwright Chromium (`headless shell 1255`)**, **@axe-core/playwright (`4.14.1`)**, **Husky (`9.1.7`)**, **lint-staged (`17.7.0`)** — MIT / MPL-2.0 Licenses (unit, API/CORS, E2E, WCAG 2.2 AA accessibility testing, PDF export rendering & hooks)

## 2. Templates & Boilerplate

- No third-party app templates, UI kits, or pre-built brief analyzers were copied. All `package.json`, workspace runners (`scripts/`), TypeScript, ESLint, Vitest, Playwright, CI, `/backend` (`server.ts`, `api/`, `clarify/`, `data/lexicon.json`, `llm/`, `pipeline/`, `rate-limit/`, `schemas/`), and `/frontend` (`app/`, `components/`, `hooks/`, `lib/`, `styles/`) modules were written specifically for BriefReady inside the official build window.

## 3. AI Tools & Assistance

- Round 1 planning, Round 2 MVP build, and Round 3 engineering implementation (Phases 1–5 + final polish: multi-doc provenance, index-preserving Decoy Shield, feasibility matrix, `v1 → v2` revision diff, Guided Option Charts, `/c/[token]` portal, 8 Starter Blueprints, Step-by-Step Chatbot, Quantitative 3-Mode Iron Triangle, Pre-LLM Classifier & multi-provider complexity-aware routing/tuning, quote-grounded milestone exports, automated test expansion, documentation, and Final Submission PDF preparation) were assisted by Google Antigravity AI coding assistant under direct human review, command execution, and verification.
- Runtime extraction routes across configured providers (`GROQ_API_KEY`, `OPENROUTER_API_KEY`, `LLM_API_KEY`, `GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`) with complexity-aware tier prioritization (`fast` | `balanced` | `reasoning`) and structured schema output (`temperature: 0`, `topP: 1`), falling back cleanly to local deterministic rules (`mode: "rules-only"`) when unconfigured or unavailable.
