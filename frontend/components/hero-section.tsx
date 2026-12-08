'use client';

import { ArrowDown, ArrowRight, ShieldCheck } from 'lucide-react';
import { InteractiveHeroPreview } from '@/frontend/components/interactive-hero-preview';

interface HeroSectionProps {
  onAnalyzeFirstRequest: () => void;
  onLoadHeroSample: () => void;
}

export function HeroSection({ onAnalyzeFirstRequest, onLoadHeroSample }: HeroSectionProps) {
  return (
    <section
      id="top"
      aria-labelledby="hero-headline"
      className="relative overflow-hidden border-b border-[#E5EAF1] bg-[#F7F9FC] dark:border-slate-800 dark:bg-[#090E1A] print:hidden"
    >
      <div className="pointer-events-none absolute inset-0 bg-grid-soft" aria-hidden="true" />

      <div className="relative mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:grid lg:grid-cols-12 lg:items-center lg:gap-10 lg:px-8 lg:py-20">
        <div className="lg:col-span-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#E5EAF1] bg-white px-3 py-1 text-xs font-semibold text-[#182B49] shadow-2xs dark:border-slate-700 dark:bg-slate-900 dark:text-indigo-200">
            <span className="h-2 w-2 rounded-full bg-[#16865D]" aria-hidden="true" />
            Evidence-Verified Project Scoping
          </div>

          <h1
            id="hero-headline"
            className="mt-5 text-4xl font-bold tracking-[-0.035em] text-[#101D35] sm:text-5xl lg:text-[3.25rem] lg:leading-[1.08] dark:text-white"
          >
            Turn Client Requests Into Clear Project Briefs.
          </h1>

          <p className="mt-5 max-w-xl text-base leading-relaxed text-[#526077] sm:text-lg dark:text-slate-300">
            Stop guessing what your clients mean. Extract confirmed requirements, identify missing
            decisions, and generate the right questions before development begins.
          </p>

          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
            <button
              type="button"
              onClick={onAnalyzeFirstRequest}
              className="group inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#101D35] px-6 py-3 text-sm font-semibold text-white shadow-sm transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#182B49] hover:px-7 active:scale-[0.98] sm:w-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8] dark:bg-indigo-700 dark:hover:bg-indigo-600"
            >
              Analyze Your First Request
              <ArrowRight
                className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </button>

            <a
              href="#how-it-works"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-[#E5EAF1] bg-white px-5 py-3 text-sm font-semibold text-[#17243A] transition-colors hover:border-[#4778E8]/50 hover:bg-[#F7F9FC] sm:w-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
            >
              See How It Works
              <ArrowDown className="h-4 w-4 text-[#4778E8]" aria-hidden="true" />
            </a>
          </div>

          <p className="mt-5 flex items-center gap-2 text-xs font-medium text-[#526077] dark:text-slate-400">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#16865D]" aria-hidden="true" />
            Evidence-backed analysis. No invented requirements. Complete control over your data.
          </p>
        </div>

        <div className="mt-10 lg:col-span-6 lg:mt-0">
          <InteractiveHeroPreview onLoadSample={onLoadHeroSample} />
        </div>
      </div>
    </section>
  );
}
