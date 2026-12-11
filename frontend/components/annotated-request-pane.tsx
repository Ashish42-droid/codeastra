'use client';

import * as HoverCard from '@radix-ui/react-hover-card';
import { useEffect, useMemo, useRef } from 'react';
import { cn } from '@/lib/cn';
import { buildHighlightedSegments, type HighlightSegment } from '@/lib/highlight';
import type { VagueTermHit, VerifiedItem } from '@/lib/brief-contract';

interface AnnotatedRequestPaneProps {
  sourceText: string;
  items: readonly VerifiedItem[];
  vagueTerms: readonly VagueTermHit[];
  selectedItemId: string | null;
  selectionSource: 'finding' | 'highlight' | null;
  selectionNonce: number;
  onSelectHighlight: (itemId: string) => void;
  onJumpToQuestions?: () => void;
}

export function AnnotatedRequestPane({
  sourceText,
  items,
  vagueTerms,
  selectedItemId,
  selectionSource,
  selectionNonce,
  onSelectHighlight,
  onJumpToQuestions,
}: AnnotatedRequestPaneProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  const segments = useMemo(
    () => buildHighlightedSegments(sourceText, items, vagueTerms),
    [sourceText, items, vagueTerms],
  );

  const selectedSegment = useMemo(
    () =>
      selectedItemId
        ? segments.find((seg) => seg.kind !== 'plain' && seg.itemIds.includes(selectedItemId))
        : undefined,
    [segments, selectedItemId],
  );

  useEffect(() => {
    if (!selectedItemId || selectionSource !== 'finding' || !containerRef.current) {
      return;
    }

    const targets = containerRef.current.querySelectorAll<HTMLElement>('[data-item-ids]');
    for (const element of targets) {
      const ids = (element.dataset.itemIds ?? '').split(' ');
      if (ids.includes(selectedItemId)) {
        const reduced =
          typeof window !== 'undefined' &&
          window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        element.scrollIntoView({
          behavior: reduced ? 'auto' : 'smooth',
          block: 'center',
        });
        break;
      }
    }
  }, [selectedItemId, selectionSource, selectionNonce]);

  const renderSegmentButton = (segment: HighlightSegment, isActive: boolean) => {
    const targetId = segment.primaryItem?.id ?? segment.itemIds[0] ?? '';
    const ariaLabel =
      segment.kind === 'unclear'
        ? `Unclear wording "${segment.text}". Click to inspect finding.`
        : `Confirmed quote "${segment.text}". Click to inspect finding.`;

    return (
      <button
        type="button"
        onClick={() => targetId && onSelectHighlight(targetId)}
        aria-label={ariaLabel}
        data-highlight-segment="true"
        data-highlight-kind={segment.kind}
        data-item-ids={segment.itemIds.join(' ')}
        data-active={isActive ? 'true' : 'false'}
        className={cn(
          'inline cursor-pointer rounded-xs px-0.5 text-left align-baseline transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8]',
          segment.kind === 'confirmed' &&
            'border-b-2 border-[#16865D] bg-[#E7F5EF] text-[#0E5E41] hover:bg-[#D1ECE0] dark:border-emerald-500 dark:bg-emerald-950 dark:text-emerald-200 dark:hover:bg-emerald-900',
          segment.kind === 'unclear' &&
            'border-b-2 border-dashed border-[#C58A25] bg-[#FEF7E7] text-[#85580A] hover:bg-[#FCECC8] dark:border-amber-500 dark:bg-amber-950 dark:text-amber-200 dark:hover:bg-amber-900',
          isActive &&
            'briefready-highlight-pulse ring-2 ring-[#4778E8] ring-offset-1 dark:ring-indigo-400',
        )}
      >
        {segment.text}
      </button>
    );
  };

  const hasFollowUps =
    sourceText.includes('[Original Request]') && sourceText.includes('[Follow-up Answers]');

  return (
    <section
      aria-labelledby="original-wording-heading"
      className="flex flex-col rounded-2xl border border-[#E5EAF1] bg-white shadow-xs dark:border-slate-800 dark:bg-[#101829]"
    >
      <div className="border-b border-[#E5EAF1] px-4 py-4 sm:px-5 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2
              id="original-wording-heading"
              className="text-base font-bold text-[#101D35] dark:text-white"
            >
              Original Request
            </h2>
            {hasFollowUps && (
              <span className="rounded-full border border-[#4778E8]/30 bg-[#EEF3FD] px-2 py-0.5 text-[11px] font-semibold text-[#182B49] dark:border-indigo-700 dark:bg-indigo-950 dark:text-indigo-200">
                Original intact + Follow-up answers
              </span>
            )}
          </div>

          <div className="flex items-center gap-3 text-xs font-semibold">
            <span className="inline-flex items-center gap-1.5 text-[#0E5E41] dark:text-emerald-200">
              <span
                aria-hidden="true"
                className="h-3 w-3 rounded-xs border border-[#16865D] bg-[#E7F5EF] dark:border-emerald-500 dark:bg-emerald-950"
              />
              Confirmed
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#85580A] dark:text-amber-200">
              <span
                aria-hidden="true"
                className="h-3 w-3 rounded-xs border border-dashed border-[#C58A25] bg-[#FEF7E7] dark:border-amber-500 dark:bg-amber-950"
              />
              Unclear
            </span>
          </div>
        </div>
        <p className="mt-1 text-xs text-[#526077] dark:text-slate-300">
          Every Confirmed or Unclear finding links to its exact quote below. Click any highlight to
          jump to its finding card.
        </p>
      </div>

      <div
        ref={containerRef}
        className="max-h-[30rem] overflow-y-auto px-4 py-4 font-sans text-sm leading-7 break-words whitespace-pre-wrap text-[#17243A] sm:px-5 lg:max-h-[calc(100vh-17rem)] dark:text-slate-100"
      >
        {segments.map((segment) => {
          if (segment.kind === 'plain') {
            return <span key={segment.id}>{segment.text}</span>;
          }

          const isActive = selectedItemId !== null && segment.itemIds.includes(selectedItemId);
          const triggerButton = renderSegmentButton(segment, isActive);

          if (!segment.vagueHit) {
            return <span key={segment.id}>{triggerButton}</span>;
          }

          return (
            <HoverCard.Root key={segment.id} openDelay={110} closeDelay={80}>
              <HoverCard.Trigger asChild>{triggerButton}</HoverCard.Trigger>
              <HoverCard.Portal>
                <HoverCard.Content
                  sideOffset={8}
                  align="start"
                  className="z-50 w-76 rounded-xl border border-[#F2D59B] bg-white p-3.5 text-left shadow-lg transition-all duration-150 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 dark:border-amber-700 dark:bg-slate-900"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#101D35] dark:text-slate-100">
                      &ldquo;{segment.vagueHit.quote}&rdquo;
                    </span>
                    <span className="rounded-full border border-[#F2D59B] bg-[#FEF7E7] px-2 py-0.5 text-[11px] font-semibold text-[#85580A] dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200">
                      Unclear
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[#526077] dark:text-slate-300">
                    <strong className="text-[#17243A] dark:text-slate-100">Why unclear:</strong>{' '}
                    {segment.vagueHit.why_vague}
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#526077] dark:text-slate-300">
                    <strong className="text-[#17243A] dark:text-slate-100">
                      Clarification needed:
                    </strong>{' '}
                    {segment.vagueHit.what_to_ask}
                  </p>
                  <HoverCard.Arrow className="fill-[#F2D59B] dark:fill-amber-700" />
                </HoverCard.Content>
              </HoverCard.Portal>
            </HoverCard.Root>
          );
        })}
      </div>

      {selectedSegment && (
        <div
          data-selected-quote-inspector="true"
          className={cn(
            'border-t px-4 py-3 text-xs sm:px-5',
            selectedSegment.kind === 'unclear'
              ? 'border-[#F2D59B] bg-[#FEF7E7]/60 dark:border-amber-800 dark:bg-amber-950/30'
              : 'border-[#B7DFCE] bg-[#E7F5EF]/60 dark:border-emerald-800 dark:bg-emerald-950/30',
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-[#101D35] dark:text-slate-100">
              Selected quote: &ldquo;{selectedSegment.text}&rdquo;
            </span>
            <span
              className={cn(
                'rounded-full border px-2 py-0.5 text-[11px] font-semibold',
                selectedSegment.kind === 'unclear'
                  ? 'border-[#F2D59B] bg-[#FEF7E7] text-[#85580A] dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200'
                  : 'border-[#B7DFCE] bg-[#E7F5EF] text-[#0E5E41] dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-200',
              )}
            >
              {selectedSegment.kind === 'unclear' ? 'Unclear' : 'Confirmed'}
            </span>
          </div>

          {selectedSegment.primaryItem && (
            <p className="mt-1 text-[#17243A] dark:text-slate-200">
              {selectedSegment.primaryItem.summary}
            </p>
          )}

          {selectedSegment.vagueHit && (
            <div className="mt-1.5 space-y-1 text-[#526077] dark:text-slate-300">
              <p>
                <strong className="text-[#17243A] dark:text-slate-100">Flag reason:</strong>{' '}
                {selectedSegment.vagueHit.why_vague}
              </p>
              <p>
                <strong className="text-[#17243A] dark:text-slate-100">Ask client:</strong>{' '}
                {selectedSegment.vagueHit.what_to_ask}
              </p>
              {onJumpToQuestions && (
                <button
                  type="button"
                  onClick={onJumpToQuestions}
                  className="mt-1 inline-flex items-center rounded-md border border-[#F2D59B] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#85580A] hover:bg-[#FEF7E7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8] dark:border-amber-700 dark:bg-slate-900 dark:text-amber-200"
                >
                  Open in Client Questions →
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
