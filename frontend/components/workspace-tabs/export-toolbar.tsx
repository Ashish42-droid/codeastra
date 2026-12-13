'use client';

import { Copy, Download, FileCheck, ListTodo, Printer } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

interface ExportToolbarProps {
  onCopyMarkdown: () => void;
  onDownloadMarkdown: () => void;
  onDownloadText: () => void;
  onCopyReceipt?: () => void;
  onDownloadReceipt?: () => void;
  onPrintPdf: () => void;
  showMilestones?: boolean;
  onToggleMilestones?: () => void;
}

export function ExportToolbar({
  onCopyMarkdown,
  onDownloadMarkdown,
  onDownloadText,
  onCopyReceipt,
  onDownloadReceipt,
  onPrintPdf,
  showMilestones = false,
  onToggleMilestones,
}: ExportToolbarProps) {
  return (
    <div
      role="group"
      aria-label="Export brief and questions"
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E5EB] bg-white px-4 py-3 shadow-xs dark:border-[#1F2937] dark:bg-[#11161F] print:hidden"
    >
      <div className="text-xs font-medium text-[#475569] dark:text-slate-300">
        Exports include your current edits with unresolved fields preserved safely.
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {onToggleMilestones && (
          <button
            type="button"
            onClick={onToggleMilestones}
            aria-expanded={showMilestones}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63]',
              showMilestones
                ? 'border-[#0F172A] bg-[#0F172A] text-white dark:border-[#0D5C63] dark:bg-[#0D5C63]'
                : 'border-[#99D5D9] bg-[#E6F4F4] text-[#0F172A] hover:bg-[#D5ECEC] dark:border-[#0D5C63] dark:bg-[#0D5C63]/30 dark:text-[#5EEAD4]',
            )}
          >
            <ListTodo className="h-3.5 w-3.5" aria-hidden="true" />
            Engineering Milestones
          </button>
        )}
        <button
          type="button"
          onClick={onCopyMarkdown}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E5EB] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#FAF9F5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
        >
          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          Copy Markdown
        </button>
        <button
          type="button"
          onClick={onDownloadMarkdown}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E5EB] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#FAF9F5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          Download .md
        </button>
        <button
          type="button"
          onClick={onDownloadText}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E5EB] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#FAF9F5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          Download .txt
        </button>
        {onCopyReceipt && (
          <button
            type="button"
            onClick={onCopyReceipt}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#B7DFCE] bg-[#E7F5EF] px-3 py-1.5 text-xs font-semibold text-[#0E5E41] transition-colors hover:bg-[#D5ECE2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200 dark:hover:bg-emerald-900"
          >
            <FileCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Copy Scope Receipt (.md)
          </button>
        )}
        {onDownloadReceipt && (
          <button
            type="button"
            onClick={onDownloadReceipt}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E5EB] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#FAF9F5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download Receipt (.md)
          </button>
        )}
        <button
          type="button"
          onClick={onPrintPdf}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#0F172A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:bg-[#0D5C63] dark:hover:bg-[#0F766E]"
        >
          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
          Print / Save PDF
        </button>
      </div>
    </div>
  );
}
