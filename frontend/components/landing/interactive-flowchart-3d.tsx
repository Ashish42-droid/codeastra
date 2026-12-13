'use client';

import {
  ArrowRight,
  Bot,
  FileText,
  GitCompareArrows,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils/cn';

interface InteractiveFlowchart3DProps {
  onJumpToAnalyze: () => void;
}

interface FlowchartNode {
  step: string;
  id: 'ingest' | 'decoy' | 'verify' | 'portal' | 'export';
  title: string;
  shortDesc: string;
  inputPacket: string;
  gateApplied: string;
  verifiedOutput: string;
  icon: typeof FileText;
}

const FLOWCHART_NODES: readonly FlowchartNode[] = [
  {
    step: '01',
    id: 'ingest',
    title: 'Ingest Docs & Threads',
    shortDesc: 'Up to 5 .pdf / .docx / .eml / threads -> 30 chunks.',
    inputPacket: 'spec-v1.pdf (4p) + slack-thread.txt',
    gateApplied: 'Local unpdf/fflate + speaker & timestamp parser (<=24,000 chars)',
    verifiedOutput: 'Ordered SourceChunk[] with global + local character offsets',
    icon: FileText,
  },
  {
    step: '02',
    id: 'decoy',
    title: 'Decoy Shield & Rules',
    shortDesc: 'Masks code/fake quotes + flags Scope x Budget risks.',
    inputPacket: 'Raw chunk text containing code blocks & "fake quote $99k"',
    gateApplied: 'UTF-16 index-preserving buildDecoyMaskedText() + 71-word lexicon',
    verifiedOutput: '0/10 injection leakage; exact highlight offsets kept intact',
    icon: ShieldAlert,
  },
  {
    step: '03',
    id: 'verify',
    title: 'Quote Verifier Gate',
    shortDesc: 'Verbatim substring check + chronological overrides.',
    inputPacket: 'Candidate claims from rules + optional LLM extractor',
    gateApplied: 'verifyQuotes() + resolveChronologicalOverrides() (supersededBy)',
    verifiedOutput: 'Pinned Confirmed/Unclear citations; unverified claims -> Missing',
    icon: ShieldCheck,
  },
  {
    step: '04',
    id: 'portal',
    title: 'Guided Chatbot & /c/[token]',
    shortDesc: 'Starter blueprints, Option Charts & 7-day client link.',
    inputPacket: 'Open Unclear/Missing decisions + optional Starter Blueprint',
    gateApplied: 'Step-by-step chatbot + conflict tips + 7-day /c/[token] Redis store',
    verifiedOutput: 'Immutable [Client Clarification] revision + client Sign-Off',
    icon: Bot,
  },
  {
    step: '05',
    id: 'export',
    title: 'v1 -> v2 Diff & Milestones',
    shortDesc: 'Clarity jump ledger + GitHub MD/CSV/JSON tasks.',
    inputPacket: 'Verified v2 brief & confirmed client quotes',
    gateApplied: 'computeScopeRevisionDiff() + buildQuoteGroundedTasks()',
    verifiedOutput: 'v1 -> v2 decision diff + quote-pinned GitHub milestones',
    icon: GitCompareArrows,
  },
] as const;

export function InteractiveFlowchart3D({ onJumpToAnalyze }: InteractiveFlowchart3DProps) {
  const [activeIndex, setActiveIndex] = useState(2);
  const [inView, setInView] = useState(false);
  const [tilt, setTilt] = useState<{ rx: number; ry: number; mx: number; my: number }>({
    rx: 0,
    ry: 0,
    mx: 50,
    my: 50,
  });
  const stageRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);
  const latestPosRef = useRef<{ rx: number; ry: number; mx: number; my: number } | null>(null);

  const activeNode = FLOWCHART_NODES[activeIndex] ?? FLOWCHART_NODES[0]!;
  const activeRatio = activeIndex / (FLOWCHART_NODES.length - 1);

  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof window === 'undefined') {
      return;
    }
    if (
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      typeof IntersectionObserver === 'undefined'
    ) {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold: 0.14 },
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const handlePointerMove = (event: React.MouseEvent<HTMLDivElement>) => {
    if (
      typeof window !== 'undefined' &&
      (window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
        window.matchMedia('(pointer: coarse)').matches)
    ) {
      return;
    }
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) {
      return;
    }
    const px = (event.clientX - rect.left) / rect.width - 0.5;
    const py = (event.clientY - rect.top) / rect.height - 0.5;
    latestPosRef.current = {
      rx: Number((-py * 3.5).toFixed(2)),
      ry: Number((px * 4.5).toFixed(2)),
      mx: Math.round((px + 0.5) * 100),
      my: Math.round((py + 0.5) * 100),
    };
    if (rafRef.current === null) {
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        if (latestPosRef.current) {
          setTilt(latestPosRef.current);
        }
      });
    }
  };

  return (
    <div
      ref={stageRef}
      onMouseMove={handlePointerMove}
      onMouseLeave={() => setTilt({ rx: 0, ry: 0, mx: 50, my: 50 })}
      aria-label="Interactive 3D scoping pipeline flowchart"
      className={cn(
        'arch-perspective mt-8 space-y-5 transition-all duration-500 motion-reduce:transform-none! motion-reduce:opacity-100!',
        inView ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-95',
      )}
    >
      {/* 3D Isometric Flowchart Stage */}
      <div
        style={
          {
            transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
            '--mx': `${tilt.mx}%`,
            '--my': `${tilt.my}%`,
          } as React.CSSProperties
        }
        className="arch-preserve-3d arch-spotlight relative rounded-2xl border border-[#E2E5EB] bg-[#FAF9F5] p-4 shadow-xs transition-transform duration-200 ease-out sm:p-6 dark:border-[#1F2937] dark:bg-[#161C28]"
      >
        {/* Desktop animated horizontal SVG connector line */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1000 40"
          preserveAspectRatio="none"
          className="pointer-events-none absolute top-14 right-14 left-14 hidden h-8 w-[calc(100%-7rem)] md:block"
        >
          <path
            d="M 10 20 L 990 20"
            fill="none"
            stroke="#CBD5E1"
            strokeWidth="3"
            strokeDasharray="6 6"
          />
          <path
            d={`M 10 20 L ${Math.max(10, Math.round(activeRatio * 980 + 10))} 20`}
            fill="none"
            stroke="#0D5C63"
            strokeWidth="3.5"
            strokeDasharray="8 6"
            className="arch-flow-dash dark:stroke-[#2DD4BF]"
          />
        </svg>

        {/* Mobile animated vertical connector line */}
        <svg
          aria-hidden="true"
          viewBox="0 0 24 400"
          preserveAspectRatio="none"
          className="pointer-events-none absolute top-12 bottom-12 left-7 block h-[calc(100%-6rem)] w-5 md:hidden"
        >
          <path
            d="M 12 0 L 12 400"
            fill="none"
            stroke="#CBD5E1"
            strokeWidth="3"
            strokeDasharray="6 6"
          />
          <path
            d={`M 12 0 L 12 ${Math.max(20, Math.round(activeRatio * 400))}`}
            fill="none"
            stroke="#0D5C63"
            strokeWidth="3.5"
            strokeDasharray="8 6"
            className="arch-flow-dash dark:stroke-[#2DD4BF]"
          />
        </svg>

        <div className="relative z-10 grid grid-cols-1 gap-3.5 md:grid-cols-5">
          {FLOWCHART_NODES.map((node, idx) => {
            const Icon = node.icon;
            const isSelected = idx === activeIndex;
            const isReached = idx <= activeIndex;

            return (
              <button
                key={node.id}
                type="button"
                aria-pressed={isSelected}
                data-flowchart-node={node.id}
                onClick={() => setActiveIndex(idx)}
                style={{
                  transform: isSelected ? 'translateZ(18px) translateY(-4px)' : 'translateZ(0px)',
                }}
                className={cn(
                  'arch-preserve-3d relative flex flex-col items-start rounded-xl border border-b-[5px] p-3.5 pl-9 text-left transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] md:pl-3.5',
                  isSelected
                    ? 'border-[#0D5C63] border-b-[#0F172A] bg-white shadow-[0_14px_24px_-14px_rgba(13,92,99,0.45)] dark:border-[#2DD4BF] dark:border-b-[#0D5C63] dark:bg-[#11161F]'
                    : isReached
                      ? 'border-[#99D5D9] border-b-[#0D5C63]/70 bg-white/95 hover:-translate-y-0.5 dark:border-[#0D5C63] dark:border-b-[#0F766E] dark:bg-[#11161F]'
                      : 'border-[#CBD5E1] border-b-[#94A3B8] bg-white/85 hover:-translate-y-0.5 hover:border-[#0D5C63]/50 dark:border-[#1F2937] dark:border-b-[#0A0D12] dark:bg-[#11161F]/80',
                )}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span
                    className={cn(
                      'inline-flex h-7 w-7 items-center justify-center rounded-lg font-mono text-xs font-bold',
                      isSelected
                        ? 'bg-[#0F172A] text-white dark:bg-[#0D5C63]'
                        : isReached
                          ? 'bg-[#E6F4F4] text-[#0D5C63] dark:bg-[#0D5C63]/30 dark:text-[#2DD4BF]'
                          : 'bg-[#FAF9F5] text-[#475569] dark:bg-[#161C28] dark:text-[#CBD5E1]',
                    )}
                  >
                    {node.step}
                  </span>
                  <Icon
                    className={cn(
                      'h-4 w-4 shrink-0',
                      isSelected
                        ? 'text-[#0D5C63] dark:text-[#2DD4BF]'
                        : 'text-[#475569] dark:text-[#CBD5E1]',
                    )}
                    aria-hidden="true"
                  />
                </div>

                <h3 className="mt-2.5 text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {node.title}
                </h3>
                <p className="mt-1 text-xs leading-snug text-[#475569] dark:text-[#CBD5E1]">
                  {node.shortDesc}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Stage Inspector Card */}
      <div
        role="region"
        aria-live="polite"
        aria-label="Selected flowchart stage details"
        data-flowchart-inspector="true"
        className="rounded-2xl border border-[#CBD5E1] bg-white p-4 shadow-xs sm:p-5 dark:border-[#1F2937] dark:bg-[#11161F]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E5EB] pb-3 dark:border-[#1F2937]">
          <div className="flex items-center gap-2">
            <span className="rounded-md bg-[#0F172A] px-2 py-0.5 font-mono text-xs font-bold text-white dark:bg-[#0D5C63]">
              Stage {activeNode.step}
            </span>
            <span className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              {activeNode.title}
            </span>
          </div>
          <button
            type="button"
            onClick={onJumpToAnalyze}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#0F172A] px-3.5 py-1.5 text-xs font-semibold text-white transition-all hover:bg-[#1E293B] active:scale-[0.98] dark:bg-[#0D5C63] dark:hover:bg-[#0F766E]"
          >
            Try in Workspace
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="rounded-xl border border-[#E2E5EB] bg-[#FAF9F5] p-3 dark:border-[#1F2937] dark:bg-[#161C28]">
            <p className="font-mono text-[10px] font-bold tracking-wider text-[#475569] uppercase dark:text-[#CBD5E1]">
              Input Packet
            </p>
            <p className="mt-1 text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              {activeNode.inputPacket}
            </p>
          </div>
          <div className="rounded-xl border border-[#99D5D9] bg-[#E6F4F4]/60 p-3 dark:border-[#0D5C63] dark:bg-[#0D5C63]/20">
            <p className="font-mono text-[10px] font-bold tracking-wider text-[#0D5C63] uppercase dark:text-[#2DD4BF]">
              Rule / Gate Applied
            </p>
            <p className="mt-1 text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              {activeNode.gateApplied}
            </p>
          </div>
          <div className="rounded-xl border border-[#B7DFCE] bg-[#E7F5EF]/70 p-3 dark:border-emerald-800 dark:bg-emerald-950/40">
            <p className="font-mono text-[10px] font-bold tracking-wider text-[#0E5E41] uppercase dark:text-emerald-300">
              Verified Output
            </p>
            <p className="mt-1 text-xs font-semibold text-[#0E5E41] dark:text-emerald-200">
              {activeNode.verifiedOutput}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
