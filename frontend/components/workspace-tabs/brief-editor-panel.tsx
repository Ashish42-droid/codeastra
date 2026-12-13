'use client';

import {
  AlertTriangle,
  Bot,
  Lock,
  MessageSquareMore,
  Plus,
  RotateCcw,
  ShieldBan,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import {
  BRIEF_SECTION_TO_DECISION,
  type BriefSectionKey,
  type EditableBriefState,
} from '@/lib/export/brief-export';
import { TBC_TEXT, type KeyDecisionId } from '@/lib/api/brief-contract';
import { cn } from '@/lib/utils/cn';

interface BriefEditorPanelProps {
  state: EditableBriefState;
  onTitleChange: (title: string) => void;
  onSectionChange: (key: BriefSectionKey, value: string) => void;
  onOutOfScopeChange?: (items: string[]) => void;
  onResolveInChatbot?: (decisionKey?: KeyDecisionId) => void;
  onAskClient?: (sectionKey: BriefSectionKey) => void;
}

export function BriefEditorPanel({
  state,
  onTitleChange,
  onSectionChange,
  onOutOfScopeChange,
  onResolveInChatbot,
  onAskClient,
}: BriefEditorPanelProps) {
  const [newExclusion, setNewExclusion] = useState('');
  const outOfScopeList = state.outOfScope ?? [];

  const handleAddExclusion = () => {
    const trimmed = newExclusion.trim();
    if (!trimmed || !onOutOfScopeChange) {
      return;
    }
    if (!outOfScopeList.some((existing) => existing.toLowerCase() === trimmed.toLowerCase())) {
      onOutOfScopeChange([...outOfScopeList, trimmed]);
    }
    setNewExclusion('');
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-[#E2E5EB] bg-[#FAF9F5] px-4 py-3 text-xs leading-relaxed text-[#475569] dark:border-[#1F2937] dark:bg-[#161C28] dark:text-[#CBD5E1]">
        Confirmed fields lock verified client quotes (
        <strong className="text-[#0E5E41] dark:text-emerald-300">VERIFIED · Quoted</strong>).
        Missing decisions stay protected inside dashed{' '}
        <strong className="text-[#85580A] dark:text-amber-300">Sealed Blueprint Slots</strong> (
        {TBC_TEXT}) until confirmed.
      </div>

      <div>
        <label
          htmlFor="brief-title-input"
          className="block text-xs font-semibold tracking-wider text-[#475569] uppercase dark:text-slate-300"
        >
          Brief Title
        </label>
        <input
          id="brief-title-input"
          type="text"
          value={state.title}
          onChange={(e) => onTitleChange(e.target.value)}
          className="mt-1.5 w-full rounded-xl border border-[#E2E5EB] bg-white px-3.5 py-2.5 text-sm font-semibold text-[#0F172A] transition-colors focus-visible:border-[#0D5C63] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:border-[#1F2937] dark:bg-[#0A0D12] dark:text-slate-100 dark:focus-visible:outline-[#2DD4BF]"
        />
      </div>

      <div className="space-y-3">
        {state.sections.map((section) => {
          const isUnresolved = section.status === 'to_be_confirmed';
          const isStillTbc = section.value.trim() === TBC_TEXT;
          const inputId = `brief-section-${section.key}`;
          const decisionKey = BRIEF_SECTION_TO_DECISION[section.key];

          return (
            <div
              key={section.key}
              data-brief-field={section.key}
              data-field-status={section.status}
              className={cn(
                'rounded-xl border p-4 transition-colors',
                isUnresolved
                  ? 'border-2 border-dashed border-[#D9B978] bg-[#FAF9F5] dark:border-amber-700/80 dark:bg-[#161C28]/80'
                  : 'border-[#B7DFCE] bg-white dark:border-emerald-700 dark:bg-[#11161F]',
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {isUnresolved ? (
                    <span
                      aria-hidden="true"
                      className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-[#F2D59B] bg-[#FEF7E7] text-[#85580A] dark:border-amber-700 dark:bg-amber-950/80 dark:text-amber-200"
                    >
                      <Lock className="h-3.5 w-3.5" />
                    </span>
                  ) : (
                    <span
                      aria-hidden="true"
                      className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-[#B7DFCE] bg-[#E7F5EF] text-[#0E5E41] dark:border-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-200"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                    </span>
                  )}
                  <label
                    htmlFor={inputId}
                    className="text-sm font-semibold text-[#0F172A] dark:text-slate-100"
                  >
                    {section.label}
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {isUnresolved && !isStillTbc && (
                    <button
                      type="button"
                      onClick={() => onSectionChange(section.key, TBC_TEXT)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E2E5EB] bg-white px-2.5 py-1 text-xs font-medium text-[#0F172A] hover:bg-[#FAF9F5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:border-[#1F2937] dark:bg-[#11161F] dark:text-slate-200"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      Reset to TBC
                    </button>
                  )}

                  {isUnresolved && onResolveInChatbot && (
                    <button
                      type="button"
                      onClick={() => onResolveInChatbot(decisionKey)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#99D5D9] bg-[#E6F4F4] px-2.5 py-1 text-xs font-semibold text-[#0D5C63] hover:bg-[#D5ECEC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:border-[#0D5C63] dark:bg-[#0D5C63]/30 dark:text-[#2DD4BF]"
                    >
                      <Bot className="h-3 w-3" aria-hidden="true" />
                      Resolve in Chatbot
                    </button>
                  )}

                  {isUnresolved && onAskClient && (
                    <button
                      type="button"
                      onClick={() => onAskClient(section.key)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E2E5EB] bg-white px-2.5 py-1 text-xs font-semibold text-[#0F172A] hover:border-[#0D5C63] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:border-[#1F2937] dark:bg-[#11161F] dark:text-[#F8FAFC]"
                    >
                      <MessageSquareMore className="h-3 w-3" aria-hidden="true" />
                      Ask Client
                    </button>
                  )}

                  <span
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold',
                      isUnresolved
                        ? 'border-[#F2D59B] bg-[#FEF7E7] text-[#85580A] dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200'
                        : 'border-[#B7DFCE] bg-[#E7F5EF] text-[#0E5E41] dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-200',
                    )}
                  >
                    {isUnresolved ? `LOCKED · ${TBC_TEXT}` : 'VERIFIED · Quoted'}
                  </span>
                </div>
              </div>

              <textarea
                id={inputId}
                rows={2}
                value={section.value}
                onChange={(e) => onSectionChange(section.key, e.target.value)}
                className={cn(
                  'mt-2.5 w-full resize-y rounded-lg border px-3 py-2 text-sm leading-relaxed text-[#0F172A] transition-colors focus-visible:border-[#0D5C63] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:bg-[#0A0D12] dark:text-slate-100 dark:focus-visible:outline-[#2DD4BF]',
                  isUnresolved
                    ? 'border-[#F2D59B] bg-white font-medium text-[#85580A] dark:border-amber-700 dark:text-amber-200'
                    : 'border-[#E2E5EB] bg-white dark:border-[#1F2937]',
                )}
              />

              {section.quotes.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {section.quotes.map((quote, idx) => (
                    <span
                      key={idx}
                      className="rounded-md border border-[#B7DFCE] bg-[#E7F5EF] px-2 py-0.5 text-xs font-medium text-[#0E5E41] dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
                    >
                      Cites: &ldquo;{quote}&rdquo;
                    </span>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Explicitly Out of Scope / Protected v1 Boundaries Shield */}
      <section
        aria-labelledby="out-of-scope-shield-heading"
        className="rounded-xl border border-[#99D5D9] bg-[#E6F4F4]/45 p-4 dark:border-[#0D5C63] dark:bg-[#0D5C63]/15"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldBan
              className="h-4 w-4 shrink-0 text-[#0D5C63] dark:text-[#2DD4BF]"
              aria-hidden="true"
            />
            <h3
              id="out-of-scope-shield-heading"
              className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]"
            >
              Out of Scope &amp; Restrictions (Protected v1 Boundaries)
            </h3>
          </div>
          <span className="rounded-full border border-[#99D5D9] bg-white px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#0D5C63] dark:border-[#0D5C63] dark:bg-[#11161F] dark:text-[#2DD4BF]">
            {outOfScopeList.length} locked
          </span>
        </div>

        <p className="mt-1 text-xs text-[#475569] dark:text-[#CBD5E1]">
          Explicit non-deliverables verified from Blueprint/Client exclusions or added manually to
          prevent unpaid v1 scope creep.
        </p>

        {outOfScopeList.length > 0 ? (
          <ul className="mt-2.5 space-y-1.5 text-xs">
            {outOfScopeList.map((boundary, idx) => (
              <li
                key={`${boundary}-${idx}`}
                className="flex items-center justify-between gap-2 rounded-lg border border-[#99D5D9] bg-white px-3 py-2 text-[#0F172A] dark:border-[#0D5C63]/60 dark:bg-[#11161F] dark:text-[#F8FAFC]"
              >
                <span>• {boundary}</span>
                {onOutOfScopeChange && (
                  <button
                    type="button"
                    aria-label={`Remove out of scope item ${boundary}`}
                    onClick={() =>
                      onOutOfScopeChange(outOfScopeList.filter((_, itemIdx) => itemIdx !== idx))
                    }
                    className="rounded p-1 text-[#475569] hover:text-[#9B232B] dark:text-[#CBD5E1] dark:hover:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-xs font-medium text-[#475569] italic dark:text-[#CBD5E1]">
            No v1 exclusions recorded yet. Load a Starter Blueprint or add explicit restrictions
            below.
          </p>
        )}

        {onOutOfScopeChange && (
          <div className="mt-3 flex flex-wrap gap-2">
            <label htmlFor="add-out-of-scope-input" className="sr-only">
              Add explicit out-of-scope boundary
            </label>
            <input
              id="add-out-of-scope-input"
              type="text"
              value={newExclusion}
              onChange={(e) => setNewExclusion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddExclusion();
                }
              }}
              placeholder="e.g., No native iOS/Android app or CRM migration in v1"
              className="min-w-0 flex-1 rounded-lg border border-[#E2E5EB] bg-white px-3 py-1.5 text-xs text-[#0F172A] placeholder:text-[#475569] focus-visible:border-[#0D5C63] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:border-[#1F2937] dark:bg-[#0A0D12] dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8]"
            />
            <button
              type="button"
              onClick={handleAddExclusion}
              className="inline-flex items-center gap-1 rounded-lg bg-[#0F172A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1E293B] dark:bg-[#0D5C63] dark:hover:bg-[#0F766E]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add v1 Exclusion
            </button>
          </div>
        )}
      </section>

      {state.needsClarification.length > 0 && (
        <section
          aria-labelledby="needs-clarification-heading"
          className="rounded-xl border border-[#F2D59B] bg-[#FEF7E7] p-4 dark:border-amber-700 dark:bg-amber-950/50"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle
              className="h-4 w-4 shrink-0 text-[#C58A25] dark:text-amber-300"
              aria-hidden="true"
            />
            <h3
              id="needs-clarification-heading"
              className="text-sm font-semibold text-[#85580A] dark:text-amber-200"
            >
              Needs Clarification (Not Confirmed)
            </h3>
          </div>
          <p className="mt-1 text-xs text-[#85580A] dark:text-amber-100">
            Vague client phrases are kept here separately and are never promoted into confirmed
            scope above.
          </p>
          <ul className="mt-2.5 space-y-2 text-xs text-[#0F172A] dark:text-slate-100">
            {state.needsClarification.map((note) => (
              <li
                key={note.id}
                className="rounded-lg border border-[#F2D59B] bg-white p-2.5 dark:border-amber-800 dark:bg-[#11161F]"
              >
                <p className="font-semibold text-[#0F172A] dark:text-slate-100">
                  &ldquo;{note.quote}&rdquo;
                </p>
                <p className="mt-0.5 text-[#475569] dark:text-slate-300">{note.why_vague}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="border-t border-[#E2E5EB] pt-3 text-xs font-medium text-[#475569] dark:border-[#1F2937] dark:text-[#CBD5E1]">
        {state.footerNote}
      </p>
    </div>
  );
}
