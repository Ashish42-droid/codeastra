'use client';

import { ArrowDown, ArrowRight, ShieldCheck } from 'lucide-react';
import { InteractiveHeroPreview } from '@/components/landing/interactive-hero-preview';

interface HeroSectionProps {
  onAnalyzeFirstRequest: () => void;
  onLoadHeroSample: () => void;
}

export function HeroSection({ onAnalyzeFirstRequest, onLoadHeroSample }: HeroSectionProps) {
  return (
    <section
      id="top"
      aria-labelledby="hero-headline"
      className="relative overflow-hidden border-b border-[#E2E5EB] bg-[#FAF9F5] dark:border-[#1F2937] dark:bg-[#0A0D12] print:hidden"
    >
      <div className="pointer-events-none absolute inset-0 bg-grid-soft" aria-hidden="true" />

      <div className="relative mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:grid lg:grid-cols-12 lg:items-center lg:gap-10 lg:px-8 lg:py-16">
        <div className="lg:col-span-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#E2E5EB] bg-white px-3 py-1 text-xs font-semibold text-[#0F172A] shadow-2xs dark:border-[#1F2937] dark:bg-[#11161F] dark:text-[#2DD4BF]">
            <span className="h-2 w-2 rounded-full bg-[#16865D]" aria-hidden="true" />
            Evidence-Verified Scoping · Zero Assumptions
          </div>

          <h1
            id="hero-headline"
            className="mt-4 text-4xl font-bold tracking-[-0.035em] text-[#0F172A] sm:text-5xl lg:text-[3.15rem] lg:leading-[1.06] dark:text-[#F8FAFC]"
          >
            Turn Client Requests Into Clear Project Briefs.
          </h1>

          <p className="mt-4 max-w-lg text-base leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
            Ingest docs and threads, strip decoy risks, align clients via Option Charts, and export
            verified milestones.
          </p>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
            <button
              type="button"
              onClick={onAnalyzeFirstRequest}
              className="group inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#0F172A] px-6 py-3 text-sm font-semibold text-white shadow-sm transition-all duration-200 hover:bg-[#1E293B] active:scale-[0.98] sm:w-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:bg-[#0D5C63] dark:hover:bg-[#0F766E] dark:focus-visible:outline-[#2DD4BF]"
            >
              Analyze Your First Request
              <ArrowRight
                className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </button>

            <a
              href="#how-it-works"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-[#E2E5EB] bg-white px-5 py-3 text-sm font-semibold text-[#0F172A] transition-colors hover:border-[#0D5C63]/50 hover:bg-[#FAF9F5] sm:w-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:border-[#1F2937] dark:bg-[#11161F] dark:text-[#F8FAFC] dark:hover:bg-[#161C28]"
            >
              See How It Works
              <ArrowDown
                className="h-4 w-4 text-[#0D5C63] dark:text-[#2DD4BF]"
                aria-hidden="true"
              />
            </a>
          </div>

          <p className="mt-4 flex items-center gap-2 text-xs font-medium text-[#475569] dark:text-[#CBD5E1]">
            <ShieldCheck
              className="h-4 w-4 shrink-0 text-[#16865D] dark:text-[#2DD4BF]"
              aria-hidden="true"
            />
            Works 100% locally in rules-only mode. Every claim cites verbatim source offsets.
          </p>
        </div>

        <div className="mt-8 lg:col-span-7 lg:mt-0">
          <InteractiveHeroPreview onLoadSample={onLoadHeroSample} />
        </div>
      </div>
    </section>
  );
}
