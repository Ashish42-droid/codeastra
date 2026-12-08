'use client';

import { Copy, Download, Printer } from 'lucide-react';

interface ExportToolbarProps {
  onCopyMarkdown: () => void;
  onDownloadMarkdown: () => void;
  onDownloadText: () => void;
  onPrintPdf: () => void;
}

export function ExportToolbar({
  onCopyMarkdown,
  onDownloadMarkdown,
  onDownloadText,
  onPrintPdf,
}: ExportToolbarProps) {
  return (
    <div
      role="group"
      aria-label="Export brief and questions"
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5EAF1] bg-white px-4 py-3 shadow-xs dark:border-slate-800 dark:bg-slate-900 print:hidden"
    >
      <div className="text-xs font-medium text-[#526077] dark:text-slate-300">
        Exports include your current edits with unresolved fields preserved safely.
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onCopyMarkdown}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EAF1] bg-white px-3 py-1.5 text-xs font-semibold text-[#17243A] transition-colors hover:bg-[#F7F9FC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
        >
          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          Copy Markdown
        </button>
        <button
          type="button"
          onClick={onDownloadMarkdown}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EAF1] bg-white px-3 py-1.5 text-xs font-semibold text-[#17243A] transition-colors hover:bg-[#F7F9FC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          Download .md
        </button>
        <button
          type="button"
          onClick={onDownloadText}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EAF1] bg-white px-3 py-1.5 text-xs font-semibold text-[#17243A] transition-colors hover:bg-[#F7F9FC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          Download .txt
        </button>
        <button
          type="button"
          onClick={onPrintPdf}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#101D35] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#182B49] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8] dark:bg-indigo-700 dark:hover:bg-indigo-600"
        >
          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
          Print / Save PDF
        </button>
      </div>
    </div>
  );
}
