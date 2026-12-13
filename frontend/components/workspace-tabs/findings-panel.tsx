'use client';

import { ArrowUpRight, Check, Pencil, ShieldCheck, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { StatusBadge } from '@/components/ui/status-badge';
import { cn } from '@/lib/utils/cn';
import type { Label, VagueTermHit, VerifiedItem } from '@/lib/api/brief-contract';

export type FindingsFilter = 'All' | Label;

interface FindingsPanelProps {
  items: readonly VerifiedItem[];
  vagueTerms: readonly VagueTermHit[];
  downgradeCount: number;
  filter: FindingsFilter;
  onFilterChange: (next: FindingsFilter) => void;
  selectedItemId: string | null;
  selectionSource: 'finding' | 'highlight' | null;
  selectionNonce: number;
  onSelectFinding: (itemId: string) => void;
  onEditFindingSummary: (itemId: string, nextSummary: string) => void;
}

const SOURCE_LABELS: Record<VerifiedItem['source'], string> = {
  rule: 'Rule engine',
  llm: 'AI extracted',
  gap: 'Decision gap check',
};

const LABEL_ORDER: Label[] = ['Confirmed', 'Unclear', 'Missing'];

function buildRequirementTitle(item: VerifiedItem): string {
  const cleanCat = item.category.charAt(0).toUpperCase() + item.category.slice(1);
  if (item.decisionKey) {
    const labelMap: Record<string, string> = {
      scope_pages: 'Scope & Page Count',
      core_features: 'Core Features & User Actions',
      content_provider: 'Content & Asset Provider',
      deadline: 'Target Deadline',
      definition_of_done: 'Definition of Done',
      budget: 'Budget & Constraints',
      audience: 'Target Audience',
      platform_tech: 'Platform, Tech & Hosting',
      revision_rounds: 'Revision Rounds',
      payment_ownership: 'Payment & Ownership',
    };
    return labelMap[item.decisionKey] ?? cleanCat;
  }
  return item.quote ? `${cleanCat}: "${item.quote}"` : cleanCat;
}

export function FindingsPanel({
  items,
  vagueTerms,
  downgradeCount,
  filter,
  onFilterChange,
  selectedItemId,
  selectionSource,
  selectionNonce,
  onSelectFinding,
  onEditFindingSummary,
}: FindingsPanelProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftSummary, setDraftSummary] = useState('');

  const counts = {
    All: items.length,
    Confirmed: items.filter((i) => i.label === 'Confirmed').length,
    Unclear: items.filter((i) => i.label === 'Unclear').length,
    Missing: items.filter((i) => i.label === 'Missing').length,
  };

  useEffect(() => {
    if (!selectedItemId || selectionSource !== 'highlight' || !listRef.current) {
      return;
    }
    const cards = listRef.current.querySelectorAll<HTMLElement>('[data-finding-id]');
    for (const card of cards) {
      if (card.dataset.findingId === selectedItemId) {
        const reduced =
          typeof window !== 'undefined' &&
          window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        card.scrollIntoView({
          behavior: reduced ? 'auto' : 'smooth',
          block: 'nearest',
        });
        break;
      }
    }
  }, [selectedItemId, selectionSource, selectionNonce]);

  const groupsToShow = filter === 'All' ? LABEL_ORDER : [filter];

  return (
    <div ref={listRef} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E5EB] bg-[#FAF9F5] px-3.5 py-2.5 text-xs text-[#475569] dark:border-[#1F2937] dark:bg-[#0A0D12] dark:text-[#CBD5E1]">
        <span className="inline-flex items-center gap-1.5 font-medium text-[#0F172A] dark:text-slate-100">
          <ShieldCheck className="h-4 w-4 text-[#16865D]" aria-hidden="true" />
          Evidence check: {counts.Confirmed} confirmed, {vagueTerms.length} vague span
          {vagueTerms.length === 1 ? '' : 's'}, {downgradeCount} unverified claim
          {downgradeCount === 1 ? '' : 's'} downgraded
        </span>
      </div>

      <div
        role="group"
        aria-label="Filter findings by status"
        className="flex flex-wrap items-center gap-2"
      >
        {(['Confirmed', 'Unclear', 'Missing', 'All'] as const).map((option) => {
          const active = filter === option;
          return (
            <button
              key={option}
              type="button"
              onClick={() => onFilterChange(option)}
              aria-pressed={active}
              className={cn(
                'rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63]',
                active
                  ? 'border-[#0F172A] bg-[#0F172A] text-white dark:border-[#0D5C63] dark:bg-[#0D5C63]'
                  : 'border-[#E2E5EB] bg-white text-[#0F172A] hover:border-[#0D5C63]/50 hover:bg-[#FAF9F5] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700',
              )}
            >
              {option} ({counts[option]})
            </button>
          );
        })}
      </div>

      <div className="space-y-5">
        {groupsToShow.map((groupLabel) => {
          const groupItems = items.filter((item) => item.label === groupLabel);
          if (groupItems.length === 0) {
            return (
              <div
                key={groupLabel}
                className="rounded-xl border border-[#E2E5EB] bg-[#FAF9F5] px-4 py-3 text-sm text-[#475569] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              >
                No {groupLabel.toLowerCase()} findings in this request.
              </div>
            );
          }

          return (
            <section key={groupLabel} aria-label={`${groupLabel} findings`} className="space-y-2.5">
              <h3 className="text-xs font-bold tracking-wider text-[#475569] uppercase dark:text-slate-300">
                {groupLabel} ({groupItems.length})
              </h3>

              <ul className="space-y-2.5">
                {groupItems.map((item, idx) => {
                  const hasHighlight =
                    typeof item.start === 'number' &&
                    typeof item.end === 'number' &&
                    item.quote !== null;
                  const isSelected = selectedItemId === item.id;
                  const isEditing = editingId === item.id;

                  return (
                    <motion.li
                      key={item.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.22,
                        delay: Math.min(idx * 0.03, 0.24),
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      data-finding-id={item.id}
                      data-selected={isSelected ? 'true' : 'false'}
                      className={cn(
                        'rounded-xl border bg-white p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xs dark:bg-[#11161F]',
                        isSelected
                          ? 'border-[#0D5C63] ring-2 ring-[#0D5C63]/25 dark:border-[#0D5C63] dark:ring-[#2DD4BF]/30'
                          : 'border-[#E2E5EB] hover:border-[#CFD8E6] dark:border-[#1F2937] dark:hover:border-slate-700',
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge label={item.label} />
                          <span className="rounded-md bg-[#FAF9F5] px-2 py-0.5 text-xs font-medium text-[#475569] capitalize dark:bg-slate-800 dark:text-slate-300">
                            {item.category}
                          </span>
                          {item.occurrenceCount && item.occurrenceCount > 1 && (
                            <span className="rounded-md border border-[#E2E5EB] bg-[#FAF9F5] px-2 py-0.5 text-xs font-semibold text-[#0F172A] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                              Repeated {item.occurrenceCount}&times;
                            </span>
                          )}
                          {item.supersededBy && (
                            <span className="rounded-md border border-[#F2D59B] bg-[#FEF7E7] px-2 py-0.5 text-xs font-semibold text-[#85580A] dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
                              Superseded
                            </span>
                          )}
                          {item.supersedes && item.supersedes.length > 0 && (
                            <span className="rounded-md border border-[#B7DFCE] bg-[#E7F5EF] px-2 py-0.5 text-xs font-semibold text-[#0E5E41] dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
                              Latest update
                            </span>
                          )}
                          {(item.sourceName || item.speaker || item.pageOrSection) && (
                            <span className="rounded-md border border-[#E2E5EB] bg-[#FAF9F5] px-2 py-0.5 text-xs font-medium text-[#0D5C63] dark:border-slate-700 dark:bg-slate-800 dark:text-[#5EEAD4]">
                              {[
                                item.sourceName,
                                item.pageOrSection,
                                item.speaker
                                  ? item.timestamp
                                    ? `${item.speaker} · ${item.timestamp}`
                                    : item.speaker
                                  : item.timestamp,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-medium text-[#475569] dark:text-slate-400">
                            {SOURCE_LABELS[item.source]}
                          </span>
                          {!isEditing && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(item.id);
                                setDraftSummary(item.summary);
                              }}
                              aria-label={`Edit finding "${buildRequirementTitle(item)}"`}
                              className="inline-flex items-center gap-1 rounded-md border border-[#E2E5EB] bg-white px-2 py-0.5 text-xs font-semibold text-[#0F172A] hover:border-[#0D5C63]/50 hover:bg-[#FAF9F5] focus-visible:outline-2 focus-visible:outline-[#0D5C63] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                            >
                              <Pencil className="h-3 w-3" aria-hidden="true" />
                              Edit
                            </button>
                          )}
                        </div>
                      </div>

                      <h4 className="mt-2.5 text-sm font-bold text-[#0F172A] dark:text-white">
                        {buildRequirementTitle(item)}
                      </h4>

                      {isEditing ? (
                        <div className="mt-2 space-y-2">
                          <label htmlFor={`edit-finding-${item.id}`} className="sr-only">
                            Edit finding explanation
                          </label>
                          <textarea
                            id={`edit-finding-${item.id}`}
                            rows={2}
                            value={draftSummary}
                            onChange={(e) => setDraftSummary(e.target.value)}
                            className="w-full rounded-lg border border-[#0D5C63] bg-white px-3 py-1.5 text-sm text-[#0F172A] focus-visible:outline-none dark:bg-slate-950 dark:text-slate-100"
                          />
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                const cleaned = draftSummary.trim();
                                if (cleaned) {
                                  onEditFindingSummary(item.id, cleaned);
                                }
                                setEditingId(null);
                              }}
                              className="inline-flex items-center gap-1 rounded-md bg-[#0F172A] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#0F172A] dark:bg-[#0D5C63]"
                            >
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="inline-flex items-center gap-1 rounded-md border border-[#E2E5EB] bg-white px-2.5 py-1 text-xs font-medium text-[#475569] hover:bg-[#FAF9F5] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                            >
                              <X className="h-3.5 w-3.5" aria-hidden="true" />
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="mt-1 text-sm text-[#475569] dark:text-slate-300">
                          {item.summary}
                        </p>
                      )}

                      {hasHighlight && item.quote && (
                        <div className="mt-2.5">
                          <button
                            type="button"
                            onClick={() => onSelectFinding(item.id)}
                            className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-[#E2E5EB] bg-[#FAF9F5] px-2.5 py-1 text-left text-xs font-medium text-[#0F172A] transition-colors hover:border-[#0D5C63]/50 hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                          >
                            <span className="truncate">Quote: &ldquo;{item.quote}&rdquo;</span>
                            <ArrowUpRight
                              className="h-3.5 w-3.5 shrink-0 text-[#0D5C63] dark:text-[#5EEAD4]"
                              aria-hidden="true"
                            />
                            <span className="sr-only">Locate quote in original request</span>
                          </button>
                        </div>
                      )}

                      {item.why_vague && (
                        <p className="mt-2 text-xs leading-relaxed text-[#475569] dark:text-slate-300">
                          <strong className="text-[#0F172A] dark:text-slate-100">Why vague:</strong>{' '}
                          {item.why_vague}
                        </p>
                      )}

                      {item.what_to_ask && (
                        <p className="mt-1 text-xs leading-relaxed text-[#475569] dark:text-slate-300">
                          <strong className="text-[#0F172A] dark:text-slate-100">
                            Ask client:
                          </strong>{' '}
                          {item.what_to_ask}
                        </p>
                      )}

                      {item.verifier_note && (
                        <p className="mt-2 rounded-lg border border-[#F2D59B] bg-[#FEF7E7] px-2.5 py-1.5 text-xs text-[#85580A] dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
                          {item.verifier_note}
                        </p>
                      )}
                    </motion.li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
