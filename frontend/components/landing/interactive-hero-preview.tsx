'use client';

import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  FileText,
  GitCompareArrows,
  HelpCircle,
  Layers,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils/cn';

interface InteractiveHeroPreviewProps {
  onLoadSample: () => void;
}

type PreviewMode = 'provenance' | 'decoy' | 'portal';
type PreviewId = 'website' | 'modern' | 'quickly' | 'missing';

export function InteractiveHeroPreview({ onLoadSample }: InteractiveHeroPreviewProps) {
  const [mode, setMode] = useState<PreviewMode>('provenance');
  const [selectedId, setSelectedId] = useState<PreviewId>('modern');
  const [tilt, setTilt] = useState<{ rx: number; ry: number; mx: number; my: number }>({
    rx: 0,
    ry: 0,
    mx: 50,
    my: 50,
  });
  const deckRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);
  const latestPosRef = useRef<{ rx: number; ry: number; mx: number; my: number } | null>(null);

  useEffect(() => {
    return () => {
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
    const rect = deckRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) {
      return;
    }
    const px = (event.clientX - rect.left) / rect.width - 0.5;
    const py = (event.clientY - rect.top) / rect.height - 0.5;
    latestPosRef.current = {
      rx: Number((-py * 4.5).toFixed(2)),
      ry: Number((px * 5.5).toFixed(2)),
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

  const resetTilt = () => setTilt({ rx: 0, ry: 0, mx: 50, my: 50 });

  return (
    <div
      ref={deckRef}
      onMouseMove={handlePointerMove}
      onMouseLeave={resetTilt}
      aria-label="Interactive product preview"
      className="arch-perspective relative py-2"
    >
      {/* Back-layer 3D depth card (-16px Z): Multi-Doc / Provenance Stack */}
      <div
        aria-hidden="true"
        style={{
          transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) translateZ(-16px) translateY(-8px)`,
        }}
        className="arch-preserve-3d pointer-events-none absolute inset-x-3 top-0 hidden h-11 rounded-t-2xl border border-[#CBD5E1] bg-[#F1F5F9] px-4 pt-2 shadow-2xs transition-transform duration-200 ease-out sm:flex sm:items-center sm:justify-between dark:border-[#1F2937] dark:bg-[#161C28]"
      >
        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold text-[#475569] dark:text-[#CBD5E1]">
          <FileText className="h-3 w-3 text-[#0D5C63] dark:text-[#2DD4BF]" />
          spec-v1.pdf · p.2 + slack-thread.txt
        </span>
        <span className="font-mono text-[10px] text-[#475569] dark:text-[#94A3B8]">
          30-chunk provenance ledger
        </span>
      </div>

      {/* Main Middle-layer 3D Card (0px Z) */}
      <div
        style={
          {
            transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) translateZ(0px)`,
            '--mx': `${tilt.mx}%`,
            '--my': `${tilt.my}%`,
          } as React.CSSProperties
        }
        className="arch-preserve-3d arch-spotlight briefready-fade-up relative z-10 rounded-2xl border border-[#CBD5E1] bg-white p-4 shadow-[0_20px_44px_-20px_rgba(15,23,42,0.24)] transition-transform duration-200 ease-out sm:mt-4 sm:p-5 dark:border-[#1F2937] dark:bg-[#11161F]"
      >
        {/* Top bar + 3 interactive Round 3 Mode Pills */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E5EB] pb-3 dark:border-[#1F2937]">
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Preview modes"
          >
            {(
              [
                { id: 'provenance', label: '1. Provenance' },
                { id: 'decoy', label: '2. Decoy & Diff' },
                { id: 'portal', label: '3. Option Portal & Export' },
              ] as const
            ).map((pill) => {
              const active = mode === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setMode(pill.id)}
                  className={cn(
                    'rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-all active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63]',
                    active
                      ? 'border-[#0F172A] bg-[#0F172A] text-white dark:border-[#0D5C63] dark:bg-[#0D5C63]'
                      : 'border-[#E2E5EB] bg-[#FAF9F5] text-[#475569] hover:border-[#0D5C63]/50 hover:text-[#0F172A] dark:border-[#1F2937] dark:bg-[#161C28] dark:text-[#CBD5E1]',
                  )}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          <span className="rounded-full border border-[#E2E5EB] bg-[#FAF9F5] px-2.5 py-0.5 text-[11px] font-semibold text-[#0F172A] dark:border-[#1F2937] dark:bg-[#161C28] dark:text-[#CBD5E1]">
            {mode === 'portal' ? '3 of 10 confirmed' : '0 of 10 decisions confirmed'}
          </span>
        </div>

        {/* Mode 1: Multi-Doc Provenance & Quote Gate */}
        {mode === 'provenance' && (
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-12">
            <div className="rounded-xl border border-[#E2E5EB] bg-[#FAF9F5] p-3.5 sm:col-span-5 dark:border-[#1F2937] dark:bg-[#161C28]">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold tracking-wider text-[#475569] uppercase dark:text-[#CBD5E1]">
                  Client Request
                </p>
                <span className="rounded border border-[#CBD5E1] bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#0D5C63] dark:border-[#1F2937] dark:bg-[#11161F] dark:text-[#2DD4BF]">
                  Alice · 10:00
                </span>
              </div>

              <p className="mt-3 text-sm leading-7 font-medium text-[#0F172A] dark:text-[#F8FAFC]">
                Build a{' '}
                <button
                  type="button"
                  onClick={() => setSelectedId('modern')}
                  className={cn(
                    'inline rounded-xs border-b-2 border-dashed border-[#C58A25] bg-[#FEF7E7] px-1 text-[#85580A] transition-shadow focus-visible:outline-2 focus-visible:outline-[#0D5C63] dark:bg-amber-950 dark:text-amber-200',
                    selectedId === 'modern' && 'ring-2 ring-[#0D5C63] ring-offset-1',
                  )}
                >
                  modern
                </button>{' '}
                <button
                  type="button"
                  onClick={() => setSelectedId('website')}
                  className={cn(
                    'inline rounded-xs border-b-2 border-[#16865D] bg-[#E7F5EF] px-1 text-[#0E5E41] transition-shadow focus-visible:outline-2 focus-visible:outline-[#0D5C63] dark:bg-emerald-950 dark:text-emerald-200',
                    selectedId === 'website' && 'ring-2 ring-[#0D5C63] ring-offset-1',
                  )}
                >
                  website
                </button>{' '}
                <button
                  type="button"
                  onClick={() => setSelectedId('quickly')}
                  className={cn(
                    'inline rounded-xs border-b-2 border-dashed border-[#C58A25] bg-[#FEF7E7] px-1 text-[#85580A] transition-shadow focus-visible:outline-2 focus-visible:outline-[#0D5C63] dark:bg-amber-950 dark:text-amber-200',
                    selectedId === 'quickly' && 'ring-2 ring-[#0D5C63] ring-offset-1',
                  )}
                >
                  quickly
                </button>
                .
              </p>

              <div className="mt-4 rounded-lg border border-[#E2E5EB] bg-white p-2.5 text-xs text-[#475569] dark:border-[#1F2937] dark:bg-[#11161F] dark:text-[#CBD5E1]">
                <span className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">Rule:</span>{' '}
                Unsettled slots lock as{' '}
                <strong className="text-[#85580A] dark:text-amber-300">To be confirmed</strong>.
              </div>
            </div>

            <ul className="space-y-2 sm:col-span-7">
              <li
                onClick={() => setSelectedId('website')}
                className={cn(
                  'cursor-pointer rounded-xl border p-2.5 transition-all',
                  selectedId === 'website'
                    ? 'border-[#0D5C63] bg-[#E6F4F4]/50 dark:border-[#2DD4BF] dark:bg-[#0D5C63]/20'
                    : 'border-[#E2E5EB] bg-white hover:border-[#0D5C63]/40 dark:border-[#1F2937] dark:bg-[#11161F]',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0E5E41] dark:text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#16865D]" aria-hidden="true" />
                    Confirmed
                  </span>
                  <span className="rounded bg-[#E7F5EF] px-1.5 py-0.5 text-[11px] font-medium text-[#0E5E41] dark:bg-emerald-950 dark:text-emerald-200">
                    Cites &ldquo;website&rdquo;
                  </span>
                </div>
                <p className="mt-1 text-xs font-medium text-[#0F172A] dark:text-[#F8FAFC]">
                  Website &mdash; pinned to chunk #1 offsets.
                </p>
              </li>

              <li
                onClick={() => setSelectedId('modern')}
                className={cn(
                  'cursor-pointer rounded-xl border p-2.5 transition-all',
                  selectedId === 'modern'
                    ? 'border-[#0D5C63] bg-[#E6F4F4]/50 dark:border-[#2DD4BF] dark:bg-[#0D5C63]/20'
                    : 'border-[#E2E5EB] bg-white hover:border-[#0D5C63]/40 dark:border-[#1F2937] dark:bg-[#11161F]',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#85580A] dark:text-amber-300">
                    <AlertTriangle className="h-3.5 w-3.5 text-[#C58A25]" aria-hidden="true" />
                    Unclear
                  </span>
                  <span className="rounded bg-[#FEF7E7] px-1.5 py-0.5 text-[11px] font-medium text-[#85580A] dark:bg-amber-950 dark:text-amber-200">
                    Needs clarification
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#0F172A] dark:text-[#F8FAFC]">
                  Modern &amp; Quickly &mdash; queued for Option Charts.
                </p>
              </li>

              <li
                onClick={() => setSelectedId('missing')}
                className={cn(
                  'cursor-pointer rounded-xl border p-2.5 transition-all',
                  selectedId === 'missing'
                    ? 'border-[#0D5C63] bg-[#E6F4F4]/50 dark:border-[#2DD4BF] dark:bg-[#0D5C63]/20'
                    : 'border-[#E2E5EB] bg-white hover:border-[#0D5C63]/40 dark:border-[#1F2937] dark:bg-[#11161F]',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#9B232B] dark:text-rose-300">
                    <HelpCircle className="h-3.5 w-3.5 text-[#D65B62]" aria-hidden="true" />
                    Missing
                  </span>
                  <span className="rounded bg-[#FDF0F1] px-1.5 py-0.5 text-[11px] font-medium text-[#9B232B] dark:bg-rose-950 dark:text-rose-200">
                    To be confirmed
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#475569] dark:text-[#CBD5E1]">
                  Pages, features, budget, audience &amp; deadline stay locked.
                </p>
              </li>
            </ul>
          </div>
        )}

        {/* Mode 2: Index-Preserving Decoy Shield & Feasibility Matrix */}
        {mode === 'decoy' && (
          <div className="mt-4 space-y-2.5">
            <div className="rounded-xl border border-[#F2D59B] bg-[#FEF7E7]/80 p-3 dark:border-amber-800 dark:bg-amber-950/50">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#85580A] dark:text-amber-200">
                  <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                  UTF-16 Decoy Shield Active
                </span>
                <span className="font-mono text-[11px] font-semibold text-[#85580A] dark:text-amber-300">
                  0/10 false claims
                </span>
              </div>
              <p className="mt-1 font-mono text-xs text-[#475569] dark:text-[#CBD5E1]">
                Masked: <span className="line-through">fake quote &ldquo;99 pages $99k&rdquo;</span>{' '}
                &amp; code blocks at exact offsets.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="rounded-xl border border-[#E2E5EB] bg-[#FAF9F5] p-3 dark:border-[#1F2937] dark:bg-[#161C28]">
                <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  <Layers className="h-3.5 w-3.5 text-[#0D5C63] dark:text-[#2DD4BF]" />
                  Override Ledger
                </p>
                <p className="mt-1 text-xs text-[#475569] dark:text-[#CBD5E1]">
                  $3000 &rarr; <strong className="text-[#0F172A] dark:text-white">$4500</strong>{' '}
                  superseded cleanly across turns.
                </p>
              </div>
              <div className="rounded-xl border border-[#E2E5EB] bg-[#FAF9F5] p-3 dark:border-[#1F2937] dark:bg-[#161C28]">
                <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  <GitCompareArrows className="h-3.5 w-3.5 text-[#0D5C63] dark:text-[#2DD4BF]" />
                  Feasibility &amp; Diff
                </p>
                <p className="mt-1 text-xs text-[#475569] dark:text-[#CBD5E1]">
                  Flags Scope &times; Budget conflicts &amp; tracks v1 &rarr; v2 changes.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Mode 3: Guided Option Portal & Milestone Export */}
        {mode === 'portal' && (
          <div className="mt-4 space-y-2.5">
            <div className="rounded-xl border border-[#99D5D9] bg-[#E6F4F4]/60 p-3 dark:border-[#0D5C63] dark:bg-[#0D5C63]/20">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0D5C63] dark:text-[#2DD4BF]">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  /c/[token] Client Option Chart
                </span>
                <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-[#0E5E41] dark:bg-[#11161F] dark:text-emerald-300">
                  +3 Clarity Jump
                </span>
              </div>
              <p className="mt-1 text-xs text-[#0F172A] dark:text-[#F8FAFC]">
                Selected: <strong>&ldquo;Within 4 Weeks&rdquo;</strong> &rarr; verified verbatim as{' '}
                <code>[Client Clarification]</code>.
              </p>
            </div>

            <div className="rounded-xl border border-[#E2E5EB] bg-[#FAF9F5] p-3 dark:border-[#1F2937] dark:bg-[#161C28]">
              <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                Quote-Grounded Engineering Milestones
              </p>
              <p className="mt-1 font-mono text-[11px] text-[#475569] dark:text-[#CBD5E1]">
                [M1] Implement 5-page scope &middot; Cites &ldquo;5 pages&rdquo; (GitHub MD / CSV /
                JSON)
              </p>
            </div>
          </div>
        )}

        {/* Front floating Z-badge (+22px Z) + CTA footer */}
        <div
          style={{
            transform: `translateZ(22px)`,
          }}
          className="arch-preserve-3d mt-3.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E5EB] bg-[#FAF9F5]/95 px-3 py-2 shadow-xs dark:border-[#1F2937] dark:bg-[#161C28]/95"
        >
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E5EB] bg-[#FAF9F5] px-2.5 py-0.5 text-[11px] font-semibold text-[#475569] dark:border-[#1F2937] dark:bg-[#161C28] dark:text-[#CBD5E1]">
            Click modes or inspect linked evidence
          </span>
          <button
            type="button"
            onClick={onLoadSample}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D5C63] hover:text-[#0F172A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:text-[#2DD4BF] dark:hover:text-white"
          >
            Try this sample live
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
