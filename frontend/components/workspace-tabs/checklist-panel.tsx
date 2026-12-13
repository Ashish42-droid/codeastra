'use client';

import { Plus, Quote, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { StatusBadge } from '@/components/ui/status-badge';
import { cn } from '@/lib/utils/cn';
import type { EditableChecklistDecision } from '@/lib/export/brief-export';

interface ChecklistPanelProps {
  items: readonly EditableChecklistDecision[];
  onToggleItem: (id: string) => void;
  onEditItemText: (id: string, nextText: string) => void;
  onDeleteItem: (id: string) => void;
  onAddItem: (text: string) => void;
}

export function ChecklistPanel({
  items,
  onToggleItem,
  onEditItemText,
  onDeleteItem,
  onAddItem,
}: ChecklistPanelProps) {
  const [draftText, setDraftText] = useState('');
  const checkedCount = items.filter((item) => item.checked).length;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draftText.trim();
    if (!cleaned) {
      return;
    }
    onAddItem(cleaned);
    setDraftText('');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E5EB] bg-[#FAF9F5] px-4 py-2.5 dark:border-slate-700 dark:bg-slate-800/70">
        <p className="text-xs font-semibold text-[#0F172A] dark:text-slate-200">
          {checkedCount} of {items.length} key project decisions ready
        </p>
        <span className="text-xs text-[#475569] dark:text-slate-400">
          Evidence quotes shown where verified
        </span>
      </div>

      <form onSubmit={handleAdd} className="flex gap-2">
        <label htmlFor="new-checklist-item-input" className="sr-only">
          Add custom decision checklist item
        </label>
        <input
          id="new-checklist-item-input"
          type="text"
          value={draftText}
          onChange={(e) => setDraftText(e.target.value)}
          placeholder="Add a custom readiness decision..."
          className="flex-1 rounded-xl border border-[#E2E5EB] bg-white px-3.5 py-2 text-sm text-[#0F172A] placeholder:text-[#475569] focus-visible:border-[#0D5C63] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus-visible:outline-[#2DD4BF]"
        />
        <button
          type="submit"
          disabled={draftText.trim().length === 0}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E5EB] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#FAF9F5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add item
        </button>
      </form>

      {items.length === 0 ? (
        <div className="rounded-xl border border-[#E2E5EB] bg-[#FAF9F5] p-4 text-sm text-[#475569] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
          No checklist decisions yet. Add one above.
        </div>
      ) : (
        <ul className="space-y-2.5">
          {items.map((item, idx) => (
            <li
              key={item.id}
              data-checklist-id={item.id}
              className="rounded-xl border border-[#E2E5EB] bg-white p-3.5 shadow-2xs transition-colors dark:border-[#1F2937] dark:bg-[#11161F]"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <input
                    id={`chk-box-${item.id}`}
                    type="checkbox"
                    checked={item.checked}
                    onChange={() => onToggleItem(item.id)}
                    aria-label={`Mark ${item.title} completed`}
                    className="mt-1 h-4 w-4 shrink-0 cursor-pointer rounded border-slate-400 text-[#0F172A] accent-[#0F172A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:border-slate-600 dark:focus-visible:outline-[#2DD4BF]"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-[#475569] dark:text-slate-400">
                        {item.title}
                      </span>
                      <StatusBadge label={item.status} />
                    </div>
                    <label htmlFor={`chk-text-${item.id}`} className="sr-only">
                      Checklist item {idx + 1} text
                    </label>
                    <input
                      id={`chk-text-${item.id}`}
                      type="text"
                      value={item.text}
                      onChange={(e) => onEditItemText(item.id, e.target.value)}
                      className={cn(
                        'w-full rounded-md border border-transparent bg-transparent px-1.5 py-1 text-sm text-[#0F172A] hover:border-[#E2E5EB] focus-visible:border-[#0D5C63] focus-visible:outline-none dark:text-slate-100 dark:hover:border-slate-600 dark:focus-visible:border-[#2DD4BF]',
                        item.checked && 'text-[#475569] dark:text-slate-300',
                      )}
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onDeleteItem(item.id)}
                  aria-label={`Delete checklist item ${idx + 1}`}
                  className="rounded-lg p-1.5 text-[#475569] transition-colors hover:bg-[#FDF0F1] hover:text-[#9B232B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:text-slate-300 dark:hover:bg-rose-950 dark:hover:text-rose-300"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {item.quote && (
                <div className="mt-2 ml-7 inline-flex items-center gap-1.5 rounded-md border border-[#E2E5EB] bg-[#FAF9F5] px-2.5 py-1 text-xs text-[#0F172A] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  <Quote className="h-3 w-3 shrink-0 text-[#0D5C63]" aria-hidden="true" />
                  <span>&ldquo;{item.quote}&rdquo;</span>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
