'use client';

import * as HoverCard from '@radix-ui/react-hover-card';
import { History, ShieldAlert } from 'lucide-react';
import { useEffect, useMemo, useRef } from 'react';
import { cn } from '@/lib/utils/cn';
import { buildHighlightedSegments, type HighlightSegment } from '@/lib/scoping/highlight';
import type { DecoySpan, SourceChunk, VagueTermHit, VerifiedItem } from '@/lib/api/brief-contract';

interface AnnotatedRequestPaneProps {
  sourceText: string;
  items: readonly VerifiedItem[];
  vagueTerms: readonly VagueTermHit[];
  chunks?: readonly SourceChunk[];
  decoySpans?: readonly DecoySpan[];
  selectedItemId: string | null;
  selectionSource: 'finding' | 'highlight' | null;
  selectionNonce: number;
  onSelectHighlight: (itemId: string) => void;
  onJumpToQuestions?: () => void;
}

function formatItemProvenance(item: VerifiedItem | null): string | null {
  if (!item) {
    return null;
  }
  const parts: string[] = [];
  if (item.sourceName) {
    parts.push(item.sourceName);
  }
  if (item.pageOrSection) {
    parts.push(item.pageOrSection);
  }
  if (item.speaker) {
    parts.push(item.timestamp ? `${item.speaker} (${item.timestamp})` : item.speaker);
  } else if (item.timestamp) {
    parts.push(item.timestamp);
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}

export function AnnotatedRequestPane({
  sourceText,
  items,
  vagueTerms,
  chunks = [],
  decoySpans = [],
  selectedItemId,
  selectionSource,
  selectionNonce,
  onSelectHighlight,
  onJumpToQuestions,
}: AnnotatedRequestPaneProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const pendingJumpTargetRef = useRef<string | null>(null);

  const segments = useMemo(
    () => buildHighlightedSegments(sourceText, items, vagueTerms, decoySpans),
    [sourceText, items, vagueTerms, decoySpans],
  );

  const selectedSegment = useMemo(
    () =>
      selectedItemId
        ? segments.find((seg) => seg.kind !== 'plain' && seg.itemIds.includes(selectedItemId))
        : undefined,
    [segments, selectedItemId],
  );

  useEffect(() => {
    const isSupersededJump = pendingJumpTargetRef.current === selectedItemId;
    if (
      !selectedItemId ||
      (selectionSource !== 'finding' && !isSupersededJump) ||
      !containerRef.current
    ) {
      return;
    }
    pendingJumpTargetRef.current = null;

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

  const formatSupersededTarget = (segment: HighlightSegment): string => {
    const overriding = segment.supersedingItem;
    if (!overriding) {
      return 'a newer turn';
    }
    const speakerStamp = overriding.speaker
      ? overriding.timestamp
        ? `${overriding.speaker} at ${overriding.timestamp}`
        : overriding.speaker
      : overriding.timestamp
        ? overriding.timestamp
        : formatItemProvenance(overriding);
    return speakerStamp
      ? `${speakerStamp} (“${overriding.quote ?? overriding.summary}”)`
      : `“${overriding.quote ?? overriding.summary}”`;
  };

  const renderSegmentButton = (segment: HighlightSegment, isActive: boolean) => {
    const rawTargetId = segment.primaryItem?.id ?? segment.itemIds[0] ?? '';
    const jumpTargetId =
      segment.kind === 'superseded' && segment.primaryItem?.supersededBy
        ? segment.primaryItem.supersededBy
        : rawTargetId;
    const isSuperseded =
      segment.kind === 'superseded' || Boolean(segment.primaryItem?.supersededBy);
    const provenanceLabel = formatItemProvenance(segment.primaryItem);
    const ariaLabel =
      segment.kind === 'superseded'
        ? `Superseded wording "${segment.text}". Click to jump to overriding claim.`
        : segment.kind === 'unclear'
          ? `Unclear wording "${segment.text}". Click to inspect finding.`
          : `Confirmed quote "${segment.text}". Click to inspect finding.`;

    return (
      <button
        type="button"
        onClick={() => {
          if (!jumpTargetId) {
            return;
          }
          pendingJumpTargetRef.current =
            segment.kind === 'superseded' && segment.primaryItem?.supersededBy
              ? segment.primaryItem.supersededBy
              : null;
          onSelectHighlight(jumpTargetId);
        }}
        data-superseded-target={
          segment.kind === 'superseded' && segment.primaryItem?.supersededBy
            ? segment.primaryItem.supersededBy
            : undefined
        }
        aria-label={ariaLabel}
        title={
          segment.kind === 'superseded'
            ? `Superseded by ${formatSupersededTarget(segment)}`
            : (provenanceLabel ?? undefined)
        }
        data-highlight-segment="true"
        data-highlight-kind={segment.kind}
        data-item-ids={segment.itemIds.join(' ')}
        data-active={isActive ? 'true' : 'false'}
        className={cn(
          'inline cursor-pointer rounded-xs px-0.5 text-left align-baseline transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63]',
          segment.kind === 'confirmed' &&
            'border-b-2 border-[#16865D] bg-[#E7F5EF] text-[#0E5E41] hover:bg-[#D1ECE0] dark:border-emerald-500 dark:bg-emerald-950 dark:text-emerald-200 dark:hover:bg-emerald-900',
          segment.kind === 'unclear' &&
            'border-b-2 border-dashed border-[#C58A25] bg-[#FEF7E7] text-[#85580A] hover:bg-[#FCECC8] dark:border-amber-500 dark:bg-amber-950 dark:text-amber-200 dark:hover:bg-amber-900',
          isSuperseded &&
            'border-b-2 border-dotted border-[#85580A] bg-[#F1F5F9] text-[#475569] line-through hover:bg-[#E2E8F0] dark:border-amber-500/80 dark:bg-slate-800/80 dark:text-slate-300',
          isActive &&
            'briefready-highlight-pulse ring-2 ring-[#0D5C63] ring-offset-1 dark:ring-[#2DD4BF]',
        )}
      >
        {segment.text}
      </button>
    );
  };

  const hasFollowUps =
    sourceText.includes('[Original Request]') && sourceText.includes('[Follow-up Answers]');
  const distinctSources = Array.from(new Set(chunks.map((c) => c.sourceName)));
  const selectedProvenance = selectedSegment
    ? formatItemProvenance(selectedSegment.primaryItem)
    : null;

  return (
    <section
      aria-labelledby="original-wording-heading"
      className="flex flex-col rounded-2xl border border-[#E2E5EB] bg-white shadow-xs dark:border-[#1F2937] dark:bg-[#11161F]"
    >
      <div className="border-b border-[#E2E5EB] px-4 py-4 sm:px-5 dark:border-[#1F2937]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2
              id="original-wording-heading"
              className="text-base font-bold text-[#0F172A] dark:text-white"
            >
              Original Request
            </h2>
            {hasFollowUps && (
              <span className="rounded-full border border-[#0D5C63]/30 bg-[#E6F4F4] px-2 py-0.5 text-[11px] font-semibold text-[#0F172A] dark:border-[#0D5C63] dark:bg-[#0D5C63]/30 dark:text-[#5EEAD4]">
                Original intact + Follow-up answers
              </span>
            )}
            {chunks.length > 1 && (
              <span className="rounded-full border border-[#E2E5EB] bg-[#FAF9F5] px-2 py-0.5 text-[11px] font-semibold text-[#475569] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                {distinctSources.length} source{distinctSources.length === 1 ? '' : 's'} ·{' '}
                {chunks.length} chunks
              </span>
            )}
          </div>

          <div
            aria-label="Source X-Ray legend"
            className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold"
          >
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
            <span className="inline-flex items-center gap-1.5 text-[#475569] dark:text-slate-300">
              <span
                aria-hidden="true"
                className="h-3 w-3 rounded-xs border border-dotted border-[#85580A] bg-[#F1F5F9] dark:border-amber-500/80 dark:bg-slate-800"
              />
              Superseded
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#475569] dark:text-slate-300">
              <span
                aria-hidden="true"
                className="h-3 w-3 rounded-xs border border-[#CBD5E1] bg-[repeating-linear-gradient(135deg,#F1F5F9,#F1F5F9_3px,#E2E8F0_3px,#E2E8F0_6px)] dark:border-slate-600 dark:bg-[repeating-linear-gradient(135deg,#1E293B,#1E293B_3px,#334155_3px,#334155_6px)]"
              />
              Masked Decoy
            </span>
          </div>
        </div>
        <p className="mt-1 text-xs text-[#475569] dark:text-slate-300">
          Every Confirmed or Unclear finding links to its exact quote and source chunk. Decoy blocks
          and superseded turns stay isolated below.
        </p>
      </div>

      <div
        ref={containerRef}
        className="max-h-[30rem] overflow-y-auto px-4 py-4 font-sans text-sm leading-7 break-words whitespace-pre-wrap text-[#0F172A] sm:px-5 lg:max-h-[calc(100vh-17rem)] dark:text-slate-100"
      >
        {segments.map((segment) => {
          if (segment.kind === 'plain') {
            return <span key={segment.id}>{segment.text}</span>;
          }

          if (segment.kind === 'decoy') {
            const decoyReason = segment.decoyReason ?? 'masked decoy';
            return (
              <HoverCard.Root key={segment.id} openDelay={110} closeDelay={80}>
                <HoverCard.Trigger asChild>
                  <span
                    tabIndex={0}
                    data-highlight-segment="true"
                    data-highlight-kind="decoy"
                    data-decoy-pill="true"
                    aria-label={`Masked decoy (${decoyReason}): ignored by deterministic extraction`}
                    className="inline-flex flex-wrap items-baseline gap-1 rounded-sm border border-[#CBD5E1] bg-[repeating-linear-gradient(135deg,#F1F5F9,#F1F5F9_5px,#E2E8F0_5px,#E2E8F0_10px)] px-1 py-0.5 align-baseline text-[#475569] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:border-slate-700 dark:bg-[repeating-linear-gradient(135deg,#1E293B,#1E293B_5px,#0F172A_5px,#0F172A_10px)] dark:text-slate-300"
                  >
                    <span className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-1.5 py-0 font-mono text-[10px] font-bold tracking-tight text-[#0F172A] no-underline dark:border-slate-600 dark:bg-[#0A0D12] dark:text-slate-100">
                      <ShieldAlert
                        className="h-3 w-3 text-[#9B232B] dark:text-rose-300"
                        aria-hidden="true"
                      />
                      [MASKED DECOY · {decoyReason}]
                    </span>
                    <span className="line-through opacity-85">{segment.text}</span>
                  </span>
                </HoverCard.Trigger>
                <HoverCard.Portal>
                  <HoverCard.Content
                    sideOffset={8}
                    align="start"
                    className="z-50 w-76 rounded-xl border border-[#CBD5E1] bg-white p-3.5 text-left shadow-lg dark:border-slate-700 dark:bg-[#11161F]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-[#0F172A] dark:text-slate-100">
                        MASKED DECOY
                      </span>
                      <span className="rounded-full border border-[#F1C4C7] bg-[#FDF0F1] px-2 py-0.5 text-[11px] font-semibold text-[#9B232B] dark:border-rose-800 dark:bg-rose-950 dark:text-rose-200">
                        {decoyReason}
                      </span>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-[#475569] dark:text-slate-300">
                      Ignored by deterministic extraction so attacker/code numbers cannot pollute
                      your brief.
                    </p>
                    <HoverCard.Arrow className="fill-[#CBD5E1] dark:fill-slate-700" />
                  </HoverCard.Content>
                </HoverCard.Portal>
              </HoverCard.Root>
            );
          }

          const isActive = selectedItemId !== null && segment.itemIds.includes(selectedItemId);
          const triggerButton = renderSegmentButton(segment, isActive);
          const provenance = formatItemProvenance(segment.primaryItem);

          if (segment.kind === 'superseded') {
            const overrideSummary = formatSupersededTarget(segment);
            return (
              <HoverCard.Root key={segment.id} openDelay={110} closeDelay={80}>
                <HoverCard.Trigger asChild>{triggerButton}</HoverCard.Trigger>
                <HoverCard.Portal>
                  <HoverCard.Content
                    sideOffset={8}
                    align="start"
                    className="z-50 w-76 rounded-xl border border-[#F2D59B] bg-white p-3.5 text-left shadow-lg dark:border-amber-700 dark:bg-[#11161F]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 font-semibold text-[#0F172A] dark:text-slate-100">
                        <History
                          className="h-3.5 w-3.5 text-[#85580A] dark:text-amber-300"
                          aria-hidden="true"
                        />
                        Superseded Claim
                      </span>
                      <span className="rounded-full border border-[#F2D59B] bg-[#FEF7E7] px-2 py-0.5 text-[11px] font-semibold text-[#85580A] dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200">
                        Superseded
                      </span>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-[#475569] dark:text-slate-300">
                      Superseded by{' '}
                      <strong className="text-[#0F172A] dark:text-slate-100">
                        {overrideSummary}
                      </strong>
                      .
                    </p>
                    <p className="mt-1 text-[11px] font-semibold text-[#0D5C63] dark:text-[#5EEAD4]">
                      Click highlight to jump to the active overriding finding.
                    </p>
                    <HoverCard.Arrow className="fill-[#F2D59B] dark:fill-amber-700" />
                  </HoverCard.Content>
                </HoverCard.Portal>
              </HoverCard.Root>
            );
          }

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
                  className="z-50 w-76 rounded-xl border border-[#F2D59B] bg-white p-3.5 text-left shadow-lg transition-all duration-150 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 dark:border-amber-700 dark:bg-[#11161F]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#0F172A] dark:text-slate-100">
                      &ldquo;{segment.vagueHit.quote}&rdquo;
                    </span>
                    <span className="rounded-full border border-[#F2D59B] bg-[#FEF7E7] px-2 py-0.5 text-[11px] font-semibold text-[#85580A] dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200">
                      Unclear
                    </span>
                  </div>
                  {provenance && (
                    <p className="mt-1 text-[11px] font-medium text-[#0D5C63] dark:text-[#5EEAD4]">
                      Source: {provenance}
                    </p>
                  )}
                  <p className="mt-2 text-xs leading-relaxed text-[#475569] dark:text-slate-300">
                    <strong className="text-[#0F172A] dark:text-slate-100">Why unclear:</strong>{' '}
                    {segment.vagueHit.why_vague}
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#475569] dark:text-slate-300">
                    <strong className="text-[#0F172A] dark:text-slate-100">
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
              : selectedSegment.kind === 'superseded'
                ? 'border-[#CBD5E1] bg-[#F1F5F9]/80 dark:border-slate-700 dark:bg-slate-900/60'
                : 'border-[#B7DFCE] bg-[#E7F5EF]/60 dark:border-emerald-800 dark:bg-emerald-950/30',
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-[#0F172A] dark:text-slate-100">
              Selected quote: &ldquo;{selectedSegment.text}&rdquo;
            </span>
            <div className="flex items-center gap-1.5">
              {selectedSegment.primaryItem?.supersededBy &&
                selectedSegment.kind !== 'superseded' && (
                  <span className="rounded-full border border-[#E2E5EB] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#475569] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    Superseded
                  </span>
                )}
              <span
                className={cn(
                  'rounded-full border px-2 py-0.5 text-[11px] font-semibold',
                  selectedSegment.kind === 'unclear'
                    ? 'border-[#F2D59B] bg-[#FEF7E7] text-[#85580A] dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200'
                    : selectedSegment.kind === 'superseded'
                      ? 'border-[#CBD5E1] bg-white text-[#475569] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      : 'border-[#B7DFCE] bg-[#E7F5EF] text-[#0E5E41] dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-200',
                )}
              >
                {selectedSegment.kind === 'unclear'
                  ? 'Unclear'
                  : selectedSegment.kind === 'superseded'
                    ? 'Superseded'
                    : 'Confirmed'}
              </span>
            </div>
          </div>

          {selectedProvenance && (
            <p className="mt-1 text-[11px] font-semibold text-[#0D5C63] dark:text-[#5EEAD4]">
              Pinned source: {selectedProvenance}
              {selectedSegment.primaryItem?.localStart !== undefined &&
                selectedSegment.primaryItem?.localEnd !== undefined &&
                ` · chars ${selectedSegment.primaryItem.localStart}–${selectedSegment.primaryItem.localEnd}`}
            </p>
          )}

          {selectedSegment.primaryItem && (
            <p className="mt-1 text-[#0F172A] dark:text-slate-200">
              {selectedSegment.primaryItem.summary}
            </p>
          )}

          {selectedSegment.vagueHit && (
            <div className="mt-1.5 space-y-1 text-[#475569] dark:text-slate-300">
              <p>
                <strong className="text-[#0F172A] dark:text-slate-100">Flag reason:</strong>{' '}
                {selectedSegment.vagueHit.why_vague}
              </p>
              <p>
                <strong className="text-[#0F172A] dark:text-slate-100">Ask client:</strong>{' '}
                {selectedSegment.vagueHit.what_to_ask}
              </p>
              {onJumpToQuestions && (
                <button
                  type="button"
                  onClick={onJumpToQuestions}
                  className="mt-1 inline-flex items-center rounded-md border border-[#F2D59B] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#85580A] hover:bg-[#FEF7E7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:border-amber-700 dark:bg-[#11161F] dark:text-amber-200"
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
