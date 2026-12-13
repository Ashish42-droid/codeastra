'use client';

import * as Accordion from '@radix-ui/react-accordion';
import {
  ArrowRight,
  Bug,
  ChevronDown,
  FileText,
  GitCompareArrows,
  Lock,
  Quote,
  Share2,
  ShieldCheck,
} from 'lucide-react';
import { InteractiveFlowchart3D } from '@/components/landing/interactive-flowchart-3d';
import { BriefReadyLogo } from '@/components/ui/brand-logo';

interface LandingSectionsProps {
  onJumpToAnalyze: () => void;
  onOpenFeedback?: () => void;
}

const ROUND3_PILLARS = [
  {
    id: 'provenance',
    icon: FileText,
    badge: 'Improvement 1',
    title: 'Multi-Doc & Thread Provenance',
    description: 'Page-pinned PDFs, section-pinned DOCX, and chronological override turns.',
    diagram: 'provenance' as const,
  },
  {
    id: 'decoy',
    icon: GitCompareArrows,
    badge: 'Improvement 2',
    title: 'Decoy Shield, Feasibility & v1 → v2 Diff',
    description: 'Masks code/fake quotes offline, flags conflicts, diffs every change.',
    diagram: 'decoy' as const,
  },
  {
    id: 'portal',
    icon: Share2,
    badge: 'Improvement 3',
    title: 'Option Portal & Quote Milestones',
    description: '7-day /c/[token] client choices exporting verified GitHub tasks.',
    diagram: 'portal' as const,
  },
] as const;

const TRUST_ITEMS = [
  {
    icon: ShieldCheck,
    label: 'Zero request DB logs',
    detail: 'Source text stays in memory and browser storage.',
  },
  {
    icon: Lock,
    label: 'Local email/phone mask',
    detail: 'Redact PII in-browser before sending.',
  },
  {
    icon: Share2,
    label: '7-day TTL + Revoke',
    detail: 'Share links auto-expire or delete immediately.',
  },
  {
    icon: Quote,
    label: '100% offline fallback',
    detail: 'Runs without LLM or Redis keys.',
  },
] as const;

interface FaqItem {
  id: string;
  question: string;
  answer: string;
  refs: readonly string[];
}

const FAQ_ITEMS: readonly FaqItem[] = [
  {
    id: 'faq-hallucination',
    question: 'How does BriefReady stop AI from inventing or assuming missing requirements?',
    answer:
      'Every requirement extracted by rules or an LLM must pass the deterministic verifyQuotes() gate against the canonical cleaned source text. Any item whose quote cannot be matched verbatim with exact character offsets is stripped and downgraded to Missing. Unsettled project slots remain locked as Sealed Slots ("To be confirmed") across briefs, checklists, and receipts until the client supplies explicit text.',
    refs: [
      'Ref: verifyQuotes() Gate',
      'Ref: Sealed Blueprint Slots',
      'Ref: 10-Decision Clarity Meter',
    ],
  },
  {
    id: 'faq-multidoc',
    question: 'How does it reconcile multi-page RFPs and conflicting Slack/email replies?',
    answer:
      'Browser-local parsers extract selectable .pdf files page-by-page (unpdf), .docx files section-by-section (fflate), and pasted multi-turn threads with speaker + timestamp headers into SourceChunk[] records (up to 5 files, 24,000 chars, 30 chunks). When a newer turn updates an earlier scalar decision—such as moving a deadline or raising budget from $3,000 to $4,500—the Chronological Override Ledger marks the older claim supersededBy instead of triggering false conflict penalties, while Surgical X-Ray highlights let reviewers click directly to the active turn.',
    refs: ['Ref: SourceChunk[] Ledger', 'Ref: Chronological Override', 'Ref: Surgical X-Ray View'],
  },
  {
    id: 'faq-decoy',
    question:
      'How are pasted code snippets, prompt injections, and impossible "$500 Uber clones" handled?',
    answer:
      'Before deterministic rules run, buildDecoyMaskedText() builds a UTF-16 length-preserving shadow replacing fenced/inline code blocks, HTML/XML tags, JS/TS declarations, and "fake quote ..." injections with spaces at identical character indices—preserving exact highlight offsets while blocking false numbers and rendering inline [MASKED DECOY] badges. Meanwhile, checkFeasibilityMatrix() and the 3-Mode Iron Triangle engine (multi-currency USD/EUR/GBP/INR + scope complexity points) flag underfunded or impossible timelines and offer one-click Lean v1 or Phased Roadmap simulations.',
    refs: [
      'Ref: UTF-16 Decoy Shield',
      'Ref: checkFeasibilityMatrix()',
      'Ref: 3-Mode Iron Triangle',
    ],
  },
  {
    id: 'faq-uncertain-client',
    question: 'What if a non-technical client does not know how to answer scoping questions?',
    answer:
      'Uncertain users never face blank forms. After the first analysis, agencies or clients can choose Option 2 (4 Starter Blueprints + Step-by-Step Guided Chatbot) or open a shareable /c/[token] Client Portal link. Every one of the 10 KeyDecisionId questions renders clickable Option Charts with clear deliverables and a pre-filled custom template, plus live cross-slot Dependency Solver warnings. Explicit exclusions flow into the Out-of-Scope Shield, and every chosen phrase runs back through verifyQuotes() as a genuine verbatim quote.',
    refs: [
      'Ref: Guided Option Charts',
      'Ref: Starter Blueprints & Chatbot',
      'Ref: /c/[token] Option Portal',
    ],
  },
  {
    id: 'faq-privacy',
    question: 'Where is client data stored, and does it work without API keys or Redis?',
    answer:
      'BriefReady stores zero user accounts and zero permanent request logs—server telemetry records only numeric counters. Optional in-browser PII redaction masks emails and phone numbers before submission, and Previous Requests persist locally in browser localStorage. Shared /c/[token] clarification snapshots live in Upstash Redis (or an automatic in-memory fallback locally) with a 7-day TTL and instant DELETE revocation. Without any LLM API key, the full rules-only pipeline executes deterministically offline in milliseconds.',
    refs: [
      'Ref: Browser PII Redaction',
      'Ref: 7-Day /c/[token] TTL & Revoke',
      'Ref: Deterministic Rules-Only Mode',
    ],
  },
  {
    id: 'faq-handoff',
    question: 'What do engineering and finance teams receive once scope is locked?',
    answer:
      'Once decisions are confirmed (or signed off on /c/[token]), agencies export Quote-Grounded Engineering Milestones (Markdown, CSV, pre-filled GitHub issues/new URLs, and REST JSON) where every task cites its verbatim client quote and unresolved tasks remain marked Blocked: To be confirmed—with zero GitHub PAT storage. Alongside tickets, the 1-page Mutual Kickoff Scope Receipt embeds confirmed quotes, Protected v1 Exclusions, the v1 -> v2 revision diff, Client Sign-Off, and a verifiable SHA-256 integrity fingerprint.',
    refs: [
      'Ref: Quote-Grounded Milestones',
      'Ref: Mutual Scope Receipt',
      'Ref: SHA-256 Integrity Stamp',
    ],
  },
];

function PillarDiagram({ kind }: { kind: 'provenance' | 'decoy' | 'portal' }) {
  if (kind === 'provenance') {
    return (
      <svg
        viewBox="0 0 260 64"
        className="mt-3 h-16 w-full rounded-lg border border-[#E2E5EB] bg-[#FAF9F5] dark:border-[#1F2937] dark:bg-[#0A0D12]"
        aria-hidden="true"
      >
        <rect x="10" y="10" width="66" height="44" rx="5" fill="#FFFFFF" stroke="#CBD5E1" />
        <text x="18" y="26" fontSize="8" fontWeight="700" fill="#0F172A">
          RFP.pdf p.2
        </text>
        <rect x="18" y="32" width="48" height="6" rx="2" fill="#E6F4F4" stroke="#0D5C63" />
        <rect x="18" y="42" width="36" height="5" rx="2" fill="#E2E5EB" />
        <path d="M 80 32 L 106 32" stroke="#0D5C63" strokeWidth="1.8" strokeDasharray="3 2" />
        <rect x="110" y="10" width="66" height="44" rx="5" fill="#FFFFFF" stroke="#0D5C63" />
        <text x="118" y="26" fontSize="8" fontWeight="700" fill="#0D5C63">
          Turn 14:30
        </text>
        <text x="118" y="40" fontSize="8" fontWeight="700" fill="#0E5E41">
          $3k -&gt; $4.5k
        </text>
        <path d="M 180 32 L 198 32" stroke="#16865D" strokeWidth="1.8" />
        <rect x="202" y="14" width="48" height="36" rx="5" fill="#E7F5EF" stroke="#16865D" />
        <text x="226" y="35" textAnchor="middle" fontSize="8" fontWeight="700" fill="#0E5E41">
          Pinned
        </text>
      </svg>
    );
  }

  if (kind === 'decoy') {
    return (
      <svg
        viewBox="0 0 260 64"
        className="mt-3 h-16 w-full rounded-lg border border-[#E2E5EB] bg-[#FAF9F5] dark:border-[#1F2937] dark:bg-[#0A0D12]"
        aria-hidden="true"
      >
        <rect x="10" y="12" width="84" height="40" rx="5" fill="#FDF0F1" stroke="#F1C4C7" />
        <text x="52" y="28" textAnchor="middle" fontSize="8" fontWeight="700" fill="#9B232B">
          MASKED DECOY
        </text>
        <text x="52" y="41" textAnchor="middle" fontSize="7.5" fill="#475569">
          fake quote $99k
        </text>
        <path d="M 98 32 L 122 32" stroke="#85580A" strokeWidth="1.8" />
        <rect x="126" y="12" width="52" height="40" rx="5" fill="#FEF7E7" stroke="#F2D59B" />
        <text x="152" y="30" textAnchor="middle" fontSize="8" fontWeight="700" fill="#85580A">
          Feasible
        </text>
        <text x="152" y="42" textAnchor="middle" fontSize="7.5" fill="#85580A">
          Matrix
        </text>
        <path d="M 182 32 L 198 32" stroke="#0D5C63" strokeWidth="1.8" />
        <rect x="202" y="12" width="48" height="40" rx="5" fill="#E6F4F4" stroke="#0D5C63" />
        <text x="226" y="30" textAnchor="middle" fontSize="8" fontWeight="700" fill="#0D5C63">
          v1 -&gt; v2
        </text>
        <text x="226" y="42" textAnchor="middle" fontSize="7.5" fill="#0E5E41">
          +3 Diff
        </text>
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 260 64"
      className="mt-3 h-16 w-full rounded-lg border border-[#E2E5EB] bg-[#FAF9F5] dark:border-[#1F2937] dark:bg-[#0A0D12]"
      aria-hidden="true"
    >
      <rect x="10" y="12" width="70" height="40" rx="5" fill="#FFFFFF" stroke="#0D5C63" />
      <text x="45" y="28" textAnchor="middle" fontSize="8" fontWeight="700" fill="#0D5C63">
        /c/[token]
      </text>
      <text x="45" y="41" textAnchor="middle" fontSize="7.5" fill="#475569">
        Option Chart
      </text>
      <path d="M 84 32 L 108 32" stroke="#0D5C63" strokeWidth="1.8" />
      <rect x="112" y="12" width="66" height="40" rx="5" fill="#E7F5EF" stroke="#16865D" />
      <text x="145" y="29" textAnchor="middle" fontSize="8" fontWeight="700" fill="#0E5E41">
        Verify Gate
      </text>
      <text x="145" y="41" textAnchor="middle" fontSize="7.5" fill="#0E5E41">
        SHA-256
      </text>
      <path d="M 182 32 L 198 32" stroke="#0F172A" strokeWidth="1.8" />
      <rect x="202" y="12" width="48" height="40" rx="5" fill="#0F172A" />
      <text x="226" y="29" textAnchor="middle" fontSize="8" fontWeight="700" fill="#FFFFFF">
        GitHub
      </text>
      <text x="226" y="41" textAnchor="middle" fontSize="7.5" fill="#2DD4BF">
        Tasks
      </text>
    </svg>
  );
}

export function LandingSections({ onJumpToAnalyze, onOpenFeedback }: LandingSectionsProps) {
  return (
    <div className="print:hidden">
      {/* Section A: Interactive 3D Pipeline Flowchart */}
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
                Five Verified Stages From Raw Notes to Milestones
              </h2>
            </div>
            <p className="text-xs font-medium text-[#475569] dark:text-[#CBD5E1]">
              Select a 3D card to inspect inputs and gates.
            </p>
          </div>

          <InteractiveFlowchart3D onJumpToAnalyze={onJumpToAnalyze} />
        </div>
      </section>

      {/* Section B: Visual Chaos -> Gate -> Brief Diagram + Round 3 Pillars */}
      <section
        id="features"
        className="scroll-mt-24 border-t border-[#E2E5EB] bg-[#FAF9F5] py-14 sm:py-16 dark:border-[#1F2937] dark:bg-[#0A0D12]"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-bold tracking-wider text-[#0D5C63] uppercase dark:text-[#2DD4BF]">
                Round 3 Architecture
              </p>
              <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl dark:text-[#F8FAFC]">
                Raw Chaos In. Verified Blueprints Out.
              </h2>
            </div>
            <p className="text-xs font-medium text-[#475569] dark:text-[#CBD5E1]">
              Every claim stays isolated until proven in source text.
            </p>
          </div>

          {/* Visual Diagram Card: Raw Chaos -> Quote Gate -> Verified Brief */}
          <div
            aria-label="Raw chaos through quote gate to verified brief diagram"
            className="arch-spotlight mt-6 grid grid-cols-1 items-center gap-4 rounded-2xl border border-[#E2E5EB] bg-white p-4 sm:p-5 md:grid-cols-11 dark:border-[#1F2937] dark:bg-[#11161F]"
          >
            <div className="rounded-xl border border-[#E2E5EB] bg-[#FAF9F5] p-3.5 md:col-span-4 dark:border-[#1F2937] dark:bg-[#161C28]">
              <p className="font-mono text-[10px] font-bold tracking-wider text-[#475569] uppercase dark:text-[#CBD5E1]">
                01 · Raw Unstructured Request
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5 text-xs font-semibold">
                <span className="rounded border border-[#F2D59B] bg-[#FEF7E7] px-2 py-0.5 text-[#85580A] dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
                  &ldquo;modern&rdquo; (Unclear)
                </span>
                <span className="rounded border border-[#F2D59B] bg-[#FEF7E7] px-2 py-0.5 text-[#85580A] dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
                  &ldquo;ASAP&rdquo; (Unclear)
                </span>
                <span className="rounded border border-[#F1C4C7] bg-[#FDF0F1] px-2 py-0.5 text-[#9B232B] line-through dark:border-rose-800 dark:bg-rose-950 dark:text-rose-200">
                  $99k decoy
                </span>
              </div>
            </div>

            <div className="flex flex-col items-center justify-center gap-1 md:col-span-3">
              <div className="flex items-center gap-2 rounded-full border border-[#99D5D9] bg-[#E6F4F4] px-3.5 py-1.5 font-mono text-xs font-bold text-[#0D5C63] dark:border-[#0D5C63] dark:bg-[#0D5C63]/30 dark:text-[#2DD4BF]">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                verifyQuotes() Gate
              </div>
              <span className="text-[11px] font-medium text-[#475569] dark:text-[#CBD5E1]">
                Offset match + Decoy mask
              </span>
            </div>

            <div className="rounded-xl border border-[#B7DFCE] bg-[#E7F5EF]/60 p-3.5 md:col-span-4 dark:border-emerald-800 dark:bg-emerald-950/30">
              <p className="font-mono text-[10px] font-bold tracking-wider text-[#0E5E41] uppercase dark:text-emerald-300">
                02 · Assumption-Free Brief
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5 text-xs font-semibold">
                <span className="rounded border border-[#B7DFCE] bg-white px-2 py-0.5 text-[#0E5E41] dark:border-emerald-800 dark:bg-[#11161F] dark:text-emerald-200">
                  5 pages (Verified)
                </span>
                <span className="rounded border border-[#CBD5E1] bg-white px-2 py-0.5 text-[#475569] dark:border-slate-700 dark:bg-[#11161F] dark:text-slate-300">
                  Budget: To be confirmed
                </span>
              </div>
            </div>
          </div>

          {/* 3 Round 3 Pillars with Inline SVG Architectural Mini-Diagrams */}
          <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-3">
            {ROUND3_PILLARS.map((card) => {
              const Icon = card.icon;
              return (
                <article
                  key={card.id}
                  className="arch-spotlight rounded-2xl border border-[#E2E5EB] bg-white p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#0D5C63]/50 hover:shadow-xs dark:border-[#1F2937] dark:bg-[#11161F]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#E2E5EB] bg-[#FAF9F5] text-[#0D5C63] dark:border-[#1F2937] dark:bg-[#161C28] dark:text-[#2DD4BF]">
                      <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                    </div>
                    <span className="rounded-full border border-[#E2E5EB] bg-[#FAF9F5] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#475569] dark:border-[#1F2937] dark:bg-[#161C28] dark:text-[#CBD5E1]">
                      {card.badge}
                    </span>
                  </div>
                  <PillarDiagram kind={card.diagram} />
                  <h3 className="mt-3.5 text-base font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {card.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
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

      {/* Section D: Genuine Reference-Backed 6-Question FAQ */}
      <section
        id="faq"
        className="scroll-mt-24 border-t border-[#E2E5EB] bg-[#FAF9F5] py-14 dark:border-[#1F2937] dark:bg-[#0A0D12]"
      >
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <p className="text-xs font-bold tracking-wider text-[#0D5C63] uppercase dark:text-[#2DD4BF]">
              Frequently Asked Questions
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl dark:text-[#F8FAFC]">
              Engineering &amp; Client Workflow Answers
            </h2>
          </div>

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
                <Accordion.Content className="space-y-2.5 pb-4 text-sm leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
                  <p>{item.answer}</p>
                  <div data-faq-refs="true" className="flex flex-wrap items-center gap-1.5 pt-1">
                    {item.refs.map((refTag) => (
                      <span
                        key={refTag}
                        className="rounded-md border border-[#99D5D9] bg-[#E6F4F4] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0D5C63] dark:border-[#0D5C63] dark:bg-[#0D5C63]/25 dark:text-[#2DD4BF]"
                      >
                        {refTag}
                      </span>
                    ))}
                  </div>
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
              Drop files or paste threads above — zero login required.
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
            <BriefReadyLogo size={28} />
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
            {onOpenFeedback && (
              <button
                type="button"
                onClick={onOpenFeedback}
                className="inline-flex items-center gap-1 font-semibold text-[#0D5C63] hover:text-[#0A464C] dark:text-[#2DD4BF] dark:hover:text-white"
              >
                <Bug className="h-3.5 w-3.5" aria-hidden="true" />
                Report Issue
              </button>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
