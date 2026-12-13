'use client';

import { Code2, Copy, Download, ExternalLink, FileSpreadsheet, ListTodo, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { AnalyzeResponse } from '@/lib/api/brief-contract';
import { buildDownloadFilename, type EditableBriefState } from '@/lib/export/brief-export';
import {
  buildGitHubPrefilledIssueUrl,
  buildQuoteGroundedTasks,
  formatMilestonesAsCsv,
  formatMilestonesAsGitHubApiJson,
  formatMilestonesAsGitHubMarkdown,
  isValidGitHubRepoSlug,
} from '@/lib/export/milestone-export';
import { cn } from '@/lib/utils/cn';

interface MilestoneExportPanelProps {
  analysis: AnalyzeResponse;
  editableState: EditableBriefState;
  onCopyToClipboard: (text: string, successMessage: string) => void;
  onDownload: (content: string, filename: string, mimeType: string) => void;
  onClose: () => void;
}

export function MilestoneExportPanel({
  analysis,
  editableState,
  onCopyToClipboard,
  onDownload,
  onClose,
}: MilestoneExportPanelProps) {
  const [repoSlug, setRepoSlug] = useState('');
  const tasks = useMemo(() => buildQuoteGroundedTasks(analysis), [analysis]);
  const readyCount = tasks.filter((t) => t.status === 'ready').length;
  const blockedCount = tasks.filter((t) => t.status === 'blocked').length;
  const validRepo = isValidGitHubRepoSlug(repoSlug);

  const outOfScope = useMemo(() => editableState.outOfScope ?? [], [editableState.outOfScope]);

  const mdContent = useMemo(
    () => formatMilestonesAsGitHubMarkdown(editableState.title, tasks, outOfScope),
    [editableState.title, tasks, outOfScope],
  );
  const csvContent = useMemo(() => formatMilestonesAsCsv(tasks), [tasks]);
  const apiJsonContent = useMemo(
    () => formatMilestonesAsGitHubApiJson(editableState.title, tasks, outOfScope),
    [editableState.title, tasks, outOfScope],
  );

  return (
    <section
      aria-label="Quote-grounded engineering milestone export"
      className="rounded-2xl border border-[#99D5D9] bg-white p-5 shadow-xs dark:border-[#0D5C63] dark:bg-[#11161F] print:hidden"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E5EB] pb-3.5 dark:border-[#1F2937]">
        <div>
          <h3 className="inline-flex items-center gap-2 text-base font-bold text-[#0F172A] dark:text-white">
            <ListTodo className="h-4 w-4 text-[#0D5C63]" aria-hidden="true" />
            Quote-Grounded Engineering Milestones ({readyCount} ready · {blockedCount} blocked)
          </h3>
          <p className="mt-1 text-xs text-[#475569] dark:text-slate-300">
            Every ready engineering task cites its verbatim client quote and source provenance.
            Unresolved dependencies stay marked <strong>Blocked: To be confirmed</strong>.
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close milestone export panel"
          className="rounded-lg border border-[#E2E5EB] p-1.5 text-[#475569] hover:bg-[#FAF9F5] hover:text-[#0F172A] dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() =>
            onCopyToClipboard(mdContent, 'Copied GitHub Issues Markdown checklist to clipboard.')
          }
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E5EB] bg-[#FAF9F5] px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        >
          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          Copy Issues Markdown
        </button>
        <button
          type="button"
          onClick={() =>
            onDownload(
              csvContent,
              buildDownloadFilename(`${editableState.title}-milestones`, 'txt').replace(
                /\.txt$/,
                '.csv',
              ),
              'text/csv;charset=utf-8',
            )
          }
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E5EB] bg-[#FAF9F5] px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        >
          <FileSpreadsheet className="h-3.5 w-3.5 text-[#16865D]" aria-hidden="true" />
          Download CSV
        </button>
        <button
          type="button"
          onClick={() =>
            onCopyToClipboard(apiJsonContent, 'Copied GitHub REST API JSON payload to clipboard.')
          }
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E5EB] bg-[#FAF9F5] px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        >
          <Code2 className="h-3.5 w-3.5 text-[#0D5C63]" aria-hidden="true" />
          Copy GitHub API JSON
        </button>
        <button
          type="button"
          onClick={() =>
            onDownload(
              apiJsonContent,
              buildDownloadFilename(`${editableState.title}-github-issues`, 'txt').replace(
                /\.txt$/,
                '.json',
              ),
              'application/json;charset=utf-8',
            )
          }
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0F172A] dark:bg-[#0D5C63] dark:hover:bg-[#0F766E]"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          Download API JSON
        </button>
      </div>

      <div className="mt-4 flex flex-col gap-2 rounded-xl border border-[#E2E5EB] bg-[#FAF9F5] p-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-700 dark:bg-slate-800/70">
        <div>
          <label
            htmlFor="github-repo-slug"
            className="block text-xs font-semibold text-[#0F172A] dark:text-slate-200"
          >
            Optional GitHub repository (`owner/repo`) for 1-click pre-filled issue links
          </label>
          <p className="text-[11px] text-[#475569] dark:text-slate-400">
            Zero-auth deep links—no GitHub tokens or OAuth permissions required.
          </p>
        </div>
        <input
          id="github-repo-slug"
          type="text"
          value={repoSlug}
          onChange={(e) => setRepoSlug(e.target.value)}
          placeholder="e.g., acme/client-portal"
          className="w-full rounded-lg border border-[#E2E5EB] bg-white px-3 py-1.5 text-xs text-[#0F172A] sm:w-64 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100"
        />
      </div>

      <ul className="mt-4 max-h-72 space-y-2 overflow-y-auto pr-1">
        {tasks.map((task) => {
          const issueUrl = validRepo ? buildGitHubPrefilledIssueUrl(repoSlug, task) : null;
          return (
            <li
              key={task.id}
              className={cn(
                'flex flex-wrap items-start justify-between gap-2 rounded-xl border p-3 text-xs',
                task.status === 'blocked'
                  ? 'border-dashed border-[#F2D59B] bg-[#FEF7E7]/60 dark:border-amber-800 dark:bg-amber-950/30'
                  : 'border-[#E2E5EB] bg-white dark:border-[#1F2937] dark:bg-[#0A0D12]',
              )}
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded bg-[#FAF9F5] px-1.5 py-0.5 text-[10px] font-bold text-[#0F172A] dark:bg-slate-800 dark:text-[#5EEAD4]">
                    {task.milestone}
                  </span>
                  <span
                    className={cn(
                      'rounded-full border px-2 py-0.5 text-[10px] font-semibold',
                      task.status === 'blocked'
                        ? 'border-[#F2D59B] bg-[#FEF7E7] text-[#85580A] dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200'
                        : 'border-[#B7DFCE] bg-[#E7F5EF] text-[#0E5E41] dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-200',
                    )}
                  >
                    {task.status === 'blocked' ? 'Blocked' : 'Ready'}
                  </span>
                </div>
                <p className="font-semibold text-[#0F172A] dark:text-white">{task.title}</p>
                <p className="text-[11px] text-[#475569] dark:text-slate-300">
                  Cites: &ldquo;{task.verifiedQuote}&rdquo;
                  {task.sourceProvenance ? ` (${task.sourceProvenance})` : ''}
                </p>
              </div>

              {issueUrl && (
                <a
                  href={issueUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#E2E5EB] bg-[#FAF9F5] px-2.5 py-1 text-[11px] font-semibold text-[#0D5C63] hover:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-[#5EEAD4]"
                >
                  Open Issue
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
