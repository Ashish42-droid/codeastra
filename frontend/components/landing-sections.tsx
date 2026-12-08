'use client';

import * as Accordion from '@radix-ui/react-accordion';
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  FileDown,
  Gauge,
  HelpCircle,
  Lock,
  MessageSquareMore,
  Quote,
  SearchCheck,
  ShieldCheck,
} from 'lucide-react';

interface LandingSectionsProps {
  onJumpToAnalyze: () => void;
}

const PROBLEM_CARDS = [
  {
    icon: AlertTriangle,
    title: 'Ambiguous wording',
    description:
      'Words like "modern", "fast", or "simple" mean different things to every client and engineering team.',
  },
  {
    icon: HelpCircle,
    title: 'Hidden assumptions',
    description:
      'Teams start designing or quoting based on guesses about pages, integrations, or target dates.',
  },
  {
    icon: ShieldCheck,
    title: 'Mid-project scope creep',
    description:
      'Unclarified deliverables turn into costly revisions when expectations meet reality mid-sprint.',
  },
] as const;

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Paste the Request',
    description:
      'Drop in any unstructured email, chat thread, or RFP note. Optionally redact emails and phone numbers locally.',
  },
  {
    step: '02',
    title: 'Analyze the Evidence',
    description:
      'BriefReady checks extracted facts against verbatim wording, flags vague language, and identifies missing decisions.',
  },
  {
    step: '03',
    title: 'Generate the Project Brief',
    description:
      'Review Confirmed vs. To-be-confirmed fields, send prioritised client questions, and export a clean brief.',
  },
] as const;

const CAPABILITY_CARDS = [
  {
    icon: Quote,
    title: 'Quote Verification',
    description:
      'Every Confirmed requirement must match an exact phrase in the request, or it is automatically downgraded.',
  },
  {
    icon: SearchCheck,
    title: 'Vague Wording Detection',
    description:
      'Highlights ambiguous phrasing and explains both why it is unclear and what clarification to ask.',
  },
  {
    icon: Gauge,
    title: 'Decision Clarity Scoring',
    description:
      'Scores 10 core project decisions so teams immediately see readiness before committing to a timeline or budget.',
  },
  {
    icon: MessageSquareMore,
    title: 'Client Question Generator',
    description:
      'Builds High, Medium, and Low priority questions with explicit risk-if-unanswered notes ready to copy and send.',
  },
  {
    icon: Lock,
    title: 'Local Privacy Redaction',
    description:
      'Mask client email addresses and phone numbers inside your browser before transmitting any text.',
  },
  {
    icon: FileDown,
    title: 'Structured Brief Exports',
    description:
      'Edit briefs and readiness checklists live, append follow-up client answers, and export Markdown, TXT, or PDF.',
  },
] as const;

const FAQ_ITEMS = [
  {
    id: 'faq-hallucination',
    question: 'Does BriefReady invent missing requirements?',
    answer:
      'Never. Every Confirmed or Unclear finding must map verbatim to wording in the pasted request (or a stamped follow-up answer). Unspecified sections stay marked as "To be confirmed" across both the workspace and exports.',
  },
  {
    id: 'faq-storage',
    question: 'Are client requests stored on a server?',
    answer:
      'No. BriefReady does not persist submitted requests in any server database or analytics log. Requests you choose to keep in Previous Requests are saved solely in your browser local storage.',
  },
  {
    id: 'faq-ai-fallback',
    question: 'How does the AI interact with my text?',
    answer:
      'When an LLM provider is configured, only the submitted request text is sent during that request to extract structured candidates, which our verification gate then checks against verbatim substrings. When AI is unavailable or unconfigured, deterministic local rules still run reliably.',
  },
  {
    id: 'faq-redaction',
    question: 'Can I redact sensitive information before analyzing?',
    answer:
      'Yes. Enable "Redact emails and phone numbers" in the input workspace to mask email addresses and phone numbers right in your browser before anything is sent.',
  },
  {
    id: 'faq-teams',
    question: 'Who is BriefReady designed for?',
    answer:
      'Product agencies, engineering leads, technical consultants, and freelance builders who turn messy client discovery messages into reliable, scope-verified project briefs.',
  },
  {
    id: 'faq-followup',
    question: 'How do follow-up answers update the project brief?',
    answer:
      'Enter client replies under Client Questions and click "Apply answers & re-analyse". BriefReady preserves the original request verbatim, appends answers under [Follow-up Answers], and updates clarity scores and brief sections automatically.',
  },
] as const;

export function LandingSections({ onJumpToAnalyze }: LandingSectionsProps) {
  return (
    <div className="print:hidden">
      {/* Section A: The Problem */}
      <section className="border-t border-[#E5EAF1] bg-white py-20 sm:py-24 dark:border-slate-800 dark:bg-slate-900/60">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wider text-[#2856BD] uppercase dark:text-indigo-400">
              The Scoping Gap
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#101D35] sm:text-4xl dark:text-white">
              Most Project Delays Start With Unclear Requirements.
            </h2>
            <p className="mt-3 text-base leading-relaxed text-[#526077] dark:text-slate-300">
              Discovery notes often hide critical gaps behind confident phrasing. BriefReady
              separates what the client actually stated from what still needs confirmation.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
            {PROBLEM_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <article
                  key={card.title}
                  className="rounded-2xl border border-[#E5EAF1] bg-[#F7F9FC] p-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#4778E8]/40 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E5EAF1] bg-white text-[#101D35] dark:border-slate-700 dark:bg-slate-800 dark:text-indigo-300">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 text-lg font-semibold text-[#101D35] dark:text-white">
                    {card.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#526077] dark:text-slate-300">
                    {card.description}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section B: How It Works */}
      <section
        id="how-it-works"
        className="scroll-mt-24 border-t border-[#E5EAF1] bg-[#F7F9FC] py-20 sm:py-24 dark:border-slate-800 dark:bg-[#090E1A]"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wider text-[#2856BD] uppercase dark:text-indigo-400">
              How it works
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#101D35] sm:text-4xl dark:text-white">
              Three Steps From Raw Message to Verified Brief.
            </h2>
          </div>

          <div className="relative mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-11 right-16 left-16 hidden h-px bg-[#E5EAF1] md:block dark:bg-slate-800"
            />
            {WORKFLOW_STEPS.map((item) => (
              <div
                key={item.step}
                className="relative rounded-2xl border border-[#E5EAF1] bg-white p-6 shadow-xs transition-all duration-200 hover:-translate-y-0.5 dark:border-slate-800 dark:bg-slate-900"
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#101D35] text-xs font-bold tracking-wider text-white dark:bg-indigo-700">
                  {item.step}
                </span>
                <h3 className="mt-4 text-lg font-semibold text-[#101D35] dark:text-white">
                  {item.step} — {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#526077] dark:text-slate-300">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section C: Key Capabilities */}
      <section
        id="features"
        className="scroll-mt-24 border-t border-[#E5EAF1] bg-white py-20 sm:py-24 dark:border-slate-800 dark:bg-slate-900/60"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wider text-[#2856BD] uppercase dark:text-indigo-400">
              Capabilities
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#101D35] sm:text-4xl dark:text-white">
              Engineered for Evidence-Backed Project Scoping.
            </h2>
            <p className="mt-3 text-base leading-relaxed text-[#526077] dark:text-slate-300">
              Every output in BriefReady is traceable back to client wording, keeping teams aligned
              before design or engineering kicks off.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {CAPABILITY_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <article
                  key={card.title}
                  className="rounded-2xl border border-[#E5EAF1] bg-[#F7F9FC]/60 p-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#4778E8]/50 hover:bg-white hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-500/40"
                >
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E5EAF1] bg-white text-[#4778E8] dark:border-slate-700 dark:bg-slate-800 dark:text-indigo-400">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-[#101D35] dark:text-white">
                    {card.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#526077] dark:text-slate-300">
                    {card.description}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section D: Trust & Privacy */}
      <section
        id="privacy"
        className="scroll-mt-24 border-t border-[#E5EAF1] bg-[#F7F9FC] py-20 sm:py-24 dark:border-slate-800 dark:bg-[#090E1A]"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-2xl border border-[#E5EAF1] bg-white p-8 shadow-xs sm:p-10 dark:border-slate-800 dark:bg-slate-900">
            <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <p className="text-xs font-semibold tracking-wider text-[#2856BD] uppercase dark:text-indigo-400">
                  Privacy &amp; Control
                </p>
                <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#101D35] dark:text-white">
                  Your Client Requests Stay Yours.
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-[#526077] sm:text-base dark:text-slate-300">
                  BriefReady is designed around transparent handling of confidential discovery notes
                  — without silent storage or fabricated scope.
                </p>
              </div>

              <ul className="space-y-3 text-sm text-[#17243A] lg:col-span-5 dark:text-slate-200">
                <li className="flex items-start gap-2.5 rounded-xl border border-[#E5EAF1] bg-[#F7F9FC] p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                  <ShieldCheck
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#16865D] dark:text-emerald-400"
                    aria-hidden="true"
                  />
                  <span>
                    <strong>Zero server database logging:</strong> pasted requests are never
                    persisted on a backend database.
                  </span>
                </li>
                <li className="flex items-start gap-2.5 rounded-xl border border-[#E5EAF1] bg-[#F7F9FC] p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                  <Lock
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#4778E8] dark:text-indigo-400"
                    aria-hidden="true"
                  />
                  <span>
                    <strong>Client-side PII masking:</strong> redact emails and phone numbers in
                    your browser before analysis begins.
                  </span>
                </li>
                <li className="flex items-start gap-2.5 rounded-xl border border-[#E5EAF1] bg-[#F7F9FC] p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                  <Quote
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#101D35] dark:text-slate-300"
                    aria-hidden="true"
                  />
                  <span>
                    <strong>Transparent AI boundary:</strong> submitted text is sent to the
                    configured LLM provider solely to extract requirements, with deterministic local
                    rules as automatic fallback.
                  </span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Section E: FAQ */}
      <section
        id="faq"
        className="scroll-mt-24 border-t border-[#E5EAF1] bg-white py-20 sm:py-24 dark:border-slate-800 dark:bg-slate-900/60"
      >
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <p className="text-xs font-semibold tracking-wider text-[#2856BD] uppercase dark:text-indigo-400">
              FAQ
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#101D35] sm:text-4xl dark:text-white">
              Frequently Asked Questions
            </h2>
          </div>

          <Accordion.Root
            type="single"
            collapsible
            className="mt-10 divide-y divide-[#E5EAF1] rounded-2xl border border-[#E5EAF1] bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900"
          >
            {FAQ_ITEMS.map((item) => (
              <Accordion.Item key={item.id} value={item.id} className="group px-6">
                <Accordion.Header>
                  <Accordion.Trigger className="flex w-full items-center justify-between gap-4 py-5 text-left text-sm font-semibold text-[#101D35] transition-colors hover:text-[#2856BD] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8] sm:text-base dark:text-white dark:hover:text-indigo-300">
                    <span>{item.question}</span>
                    <ChevronDown
                      className="h-4 w-4 shrink-0 text-[#526077] transition-transform duration-200 group-data-[state=open]:rotate-180 dark:text-slate-400"
                      aria-hidden="true"
                    />
                  </Accordion.Trigger>
                </Accordion.Header>
                <Accordion.Content className="pb-5 text-sm leading-relaxed text-[#526077] dark:text-slate-300">
                  {item.answer}
                </Accordion.Content>
              </Accordion.Item>
            ))}
          </Accordion.Root>
        </div>
      </section>

      {/* Section F: Final CTA */}
      <section className="border-t border-[#E5EAF1] bg-[#101D35] py-20 text-white dark:border-slate-800">
        <div className="mx-auto max-w-4xl px-4 text-center sm:px-6 lg:px-8">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Start Every Project With Clarity.
          </h2>
          <p className="mx-auto mt-3 max-w-2xl text-base text-slate-300">
            Turn messy emails and discovery messages into verified, export-ready briefs before
            writing a single line of code.
          </p>
          <div className="mt-8 flex justify-center">
            <button
              type="button"
              onClick={onJumpToAnalyze}
              className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-[#101D35] shadow-sm transition-all duration-200 hover:bg-[#F7F9FC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              Analyze a Request
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#E5EAF1] bg-white py-10 dark:border-slate-800 dark:bg-[#090E1A]">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#101D35] text-xs font-bold text-white dark:bg-indigo-700">
              BR
            </span>
            <span className="text-sm font-bold text-[#101D35] dark:text-white">BriefReady</span>
            <span className="text-xs text-[#526077] dark:text-slate-400">
              — Evidence-backed project brief analyzer
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-[#526077] dark:text-slate-400">
            <a href="#analyze-workspace" className="hover:text-[#101D35] dark:hover:text-white">
              Workspace
            </a>
            <a href="#how-it-works" className="hover:text-[#101D35] dark:hover:text-white">
              How it works
            </a>
            <a href="#features" className="hover:text-[#101D35] dark:hover:text-white">
              Features
            </a>
            <a href="#privacy" className="hover:text-[#101D35] dark:hover:text-white">
              Privacy
            </a>
            <a href="#faq" className="hover:text-[#101D35] dark:hover:text-white">
              FAQ
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
