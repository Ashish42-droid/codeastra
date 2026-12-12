'use client';

import * as Accordion from '@radix-ui/react-accordion';
import {
  ArrowRight,
  ChevronDown,
  FileText,
  GitCompareArrows,
  Lock,
  Quote,
  Share2,
  ShieldCheck,
} from 'lucide-react';

interface LandingSectionsProps {
  onJumpToAnalyze: () => void;
}

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Ingest Docs & Threads',
    description: 'Drop up to 5 .pdf/.docx/.txt files or paste multi-turn chats.',
  },
  {
    step: '02',
    title: 'Verify, Mask & Diff',
    description: 'Pin quotes, mask code/injection decoys, and track v1 → v2 changes.',
  },
  {
    step: '03',
    title: 'Clarify & Export Tasks',
    description: 'Share a /c/[token] Option Chart link and export GitHub milestones.',
  },
] as const;

const ROUND3_PILLARS = [
  {
    icon: FileText,
    badge: 'Improvement 1',
    title: 'Multi-Doc & Thread Provenance',
    description:
      'Page-pinned PDF/DOCX extraction, speaker turns, and chronological budget/date overrides.',
  },
  {
    icon: GitCompareArrows,
    badge: 'Improvement 2',
    title: 'Decoy Shield, Feasibility & v1 → v2 Diff',
    description:
      'Masks code/fake quotes offline, flags Scope × Budget risks, and diffs every revision.',
  },
  {
    icon: Share2,
    badge: 'Improvement 3',
    title: 'Guided Option Portal & Milestone Export',
    description:
      '7-day /c/[token] client portal with 1-click presets and quote-grounded GitHub exports.',
  },
] as const;

const TRUST_ITEMS = [
  {
    icon: ShieldCheck,
    label: 'Zero request DB logs',
    detail: 'Analyzed text lives in memory and browser storage.',
  },
  {
    icon: Lock,
    label: 'Local email/phone mask',
    detail: 'Redact PII in-browser before sending.',
  },
  {
    icon: Share2,
    label: '7-day TTL + Revoke',
    detail: 'Share links expire automatically or on revoke.',
  },
  {
    icon: Quote,
    label: '100% offline fallback',
    detail: 'Full pipeline works without LLM or Redis keys.',
  },
] as const;

const FAQ_ITEMS = [
  {
    id: 'faq-hallucination',
    question: 'Does BriefReady invent missing requirements?',
    answer:
      'Never. Every Confirmed or Unclear finding must map verbatim to wording in your input or submitted answers. Unspecified slots stay marked "To be confirmed".',
  },
  {
    id: 'faq-multidoc',
    question: 'How are multi-turn updates and decoy quotes handled?',
    answer:
      'Newer turns update earlier figures via the Chronological Override Ledger instead of false penalties, while the Decoy Shield masks pasted code and prompt-injection fake quotes.',
  },
  {
    id: 'faq-portal',
    question: 'How does the /c/[token] Option Chart link work?',
    answer:
      'Share an expiring clarification link showing confirmed facts plus clickable Option Charts. Client replies re-run quote verification, raise your score live, and unlock v1 → v2 diffs.',
  },
  {
    id: 'faq-storage',
    question: 'Are client requests or GitHub tokens stored on a server?',
    answer:
      'No permanent request database or GitHub PAT storage exists. Shared /c/[token] snapshots auto-expire (7 days) or delete immediately on Revoke.',
  },
] as const;

export function LandingSections({ onJumpToAnalyze }: LandingSectionsProps) {
  return (
    <div className="print:hidden">
      {/* Section A: 3-Step Workflow */}
      <section
        id="how-it-works"
        className="scroll-mt-24 border-t border-[#E2E5EB] bg-white py-14 sm:py-16 dark:border-[#1F2937] dark:bg-[#11161F]"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-bold tracking-wider text-[#0D5C63] uppercase dark:text-[#2DD4BF]">
                How it works
              </p>
              <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl dark:text-[#F8FAFC]">
                Three Steps From Raw Notes to Verified Scope
              </h2>
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-3">
            {WORKFLOW_STEPS.map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-[#E2E5EB] bg-[#FAF9F5] p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#0D5C63]/50 hover:shadow-xs dark:border-[#1F2937] dark:bg-[#161C28]"
              >
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#0F172A] font-mono text-xs font-bold text-white dark:bg-[#0D5C63]">
                  {item.step}
                </span>
                <h3 className="mt-3 text-base font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-sm text-[#475569] dark:text-[#CBD5E1]">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section B: Round 3 Architecture Pillars */}
      <section
        id="features"
        className="scroll-mt-24 border-t border-[#E2E5EB] bg-[#FAF9F5] py-14 sm:py-16 dark:border-[#1F2937] dark:bg-[#0A0D12]"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <p className="text-xs font-bold tracking-wider text-[#0D5C63] uppercase dark:text-[#2DD4BF]">
            Round 3 Capabilities
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl dark:text-[#F8FAFC]">
            Built for Real Threads, Decoys &amp; Client Sign-Off
          </h2>

          <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-3">
            {ROUND3_PILLARS.map((card) => {
              const Icon = card.icon;
              return (
                <article
                  key={card.title}
                  className="rounded-2xl border border-[#E2E5EB] bg-white p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#0D5C63]/50 hover:shadow-xs dark:border-[#1F2937] dark:bg-[#11161F]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#E2E5EB] bg-[#FAF9F5] text-[#0D5C63] dark:border-[#1F2937] dark:bg-[#161C28] dark:text-[#2DD4BF]">
                      <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                    </div>
                    <span className="rounded-full border border-[#E2E5EB] bg-[#FAF9F5] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#475569] dark:border-[#1F2937] dark:bg-[#161C28] dark:text-[#CBD5E1]">
                      {card.badge}
                    </span>
                  </div>
                  <h3 className="mt-3.5 text-base font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {card.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
                    {card.description}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section C: Compact 4-Item Trust & Privacy Strip */}
      <section
        id="privacy"
        className="scroll-mt-24 border-t border-[#E2E5EB] bg-white py-12 dark:border-[#1F2937] dark:bg-[#11161F]"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {TRUST_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className="flex items-start gap-3 rounded-xl border border-[#E2E5EB] bg-[#FAF9F5] p-4 dark:border-[#1F2937] dark:bg-[#161C28]"
                >
                  <Icon
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#0D5C63] dark:text-[#2DD4BF]"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {item.label}
                    </p>
                    <p className="mt-0.5 text-xs text-[#475569] dark:text-[#CBD5E1]">
                      {item.detail}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section D: Compact 4-Question FAQ */}
      <section
        id="faq"
        className="scroll-mt-24 border-t border-[#E2E5EB] bg-[#FAF9F5] py-14 dark:border-[#1F2937] dark:bg-[#0A0D12]"
      >
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-center text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl dark:text-[#F8FAFC]">
            Quick Answers
          </h2>

          <Accordion.Root
            type="single"
            collapsible
            className="mt-7 divide-y divide-[#E2E5EB] rounded-2xl border border-[#E2E5EB] bg-white dark:divide-[#1F2937] dark:border-[#1F2937] dark:bg-[#11161F]"
          >
            {FAQ_ITEMS.map((item) => (
              <Accordion.Item key={item.id} value={item.id} className="group px-5">
                <Accordion.Header>
                  <Accordion.Trigger className="flex w-full items-center justify-between gap-4 py-4 text-left text-sm font-semibold text-[#0F172A] transition-colors hover:text-[#0D5C63] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] sm:text-base dark:text-[#F8FAFC] dark:hover:text-[#2DD4BF]">
                    <span>{item.question}</span>
                    <ChevronDown
                      className="h-4 w-4 shrink-0 text-[#475569] transition-transform duration-200 group-data-[state=open]:rotate-180 dark:text-[#CBD5E1]"
                      aria-hidden="true"
                    />
                  </Accordion.Trigger>
                </Accordion.Header>
                <Accordion.Content className="pb-4 text-sm leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
                  {item.answer}
                </Accordion.Content>
              </Accordion.Item>
            ))}
          </Accordion.Root>
        </div>
      </section>

      {/* Compact CTA + Footer */}
      <section className="border-t border-[#E2E5EB] bg-[#0F172A] py-12 text-white dark:border-[#1F2937]">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-5 px-4 text-center sm:flex-row sm:px-6 sm:text-left lg:px-8">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">
              Start Every Build With Verified Scope.
            </h2>
            <p className="mt-1 text-sm text-slate-300">
              Drop client files or paste threads above — zero login required.
            </p>
          </div>
          <button
            type="button"
            onClick={onJumpToAnalyze}
            className="inline-flex shrink-0 items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-[#0F172A] transition-transform hover:bg-[#FAF9F5] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            Analyze a Request
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </section>

      <footer className="border-t border-[#E2E5EB] bg-white py-8 dark:border-[#1F2937] dark:bg-[#0A0D12]">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#0F172A] text-xs font-bold text-white dark:bg-[#0D5C63]">
              BR
            </span>
            <span className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">BriefReady</span>
            <span className="text-xs text-[#475569] dark:text-[#CBD5E1]">
              — Evidence-backed client scoping
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-[#475569] dark:text-[#CBD5E1]">
            <a href="#analyze-workspace" className="hover:text-[#0F172A] dark:hover:text-white">
              Workspace
            </a>
            <a href="#how-it-works" className="hover:text-[#0F172A] dark:hover:text-white">
              How it works
            </a>
            <a href="#features" className="hover:text-[#0F172A] dark:hover:text-white">
              Round 3 Stack
            </a>
            <a href="#privacy" className="hover:text-[#0F172A] dark:hover:text-white">
              Privacy
            </a>
            <a href="#faq" className="hover:text-[#0F172A] dark:hover:text-white">
              FAQ
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
