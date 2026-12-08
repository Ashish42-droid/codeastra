'use client';

import * as Switch from '@radix-ui/react-switch';
import { BarChart3, Loader2, RotateCw, ShieldCheck, Sparkles, X } from 'lucide-react';
import { cn } from '@/frontend/lib/cn';
import { REQUEST_EXAMPLES } from '@/frontend/lib/examples';
import { MAX_INPUT_CHARS } from '@/backend/pipeline/input-guard';

interface RequestInputPanelProps {
  value: string;
  onChange: (next: string) => void;
  redactContactInfo: boolean;
  onRedactChange: (enabled: boolean) => void;
  isLoading: boolean;
  errorMessage: string | null;
  onSubmit: () => void;
  onClear: () => void;
  onToggleComparison: () => void;
  showComparison: boolean;
  textareaRef?: React.RefObject<HTMLTextAreaElement | null>;
}

export function RequestInputPanel({
  value,
  onChange,
  redactContactInfo,
  onRedactChange,
  isLoading,
  errorMessage,
  onSubmit,
  onClear,
  onToggleComparison,
  showComparison,
  textareaRef,
}: RequestInputPanelProps) {
  const charCount = value.length;
  const trimmedCount = value.trim().length;
  const isOverLimit = trimmedCount > MAX_INPUT_CHARS;

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault();
      if (!isLoading) {
        onSubmit();
      }
    }
  };

  return (
    <section
      aria-label="Project request input"
      className="rounded-2xl border border-[#E5EAF1] bg-white p-5 shadow-[0_6px_28px_-14px_rgba(16,29,53,0.1)] transition-all duration-200 hover:border-[#CFD8E6] sm:p-7 dark:border-slate-800 dark:bg-[#101829] dark:hover:border-slate-700 print:hidden"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <label
            id="input-heading"
            htmlFor="project-request-textarea"
            className="block text-xl font-bold tracking-tight text-[#101D35] dark:text-white"
          >
            Analyze a Project Request
          </label>
          <p className="mt-1 text-sm text-[#526077] dark:text-slate-300">
            Paste one client email, WhatsApp/Slack thread, or brief note. Unsettled items remain
            marked &ldquo;To be confirmed&rdquo;.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Sample inputs">
          <span className="text-xs font-semibold text-[#526077] dark:text-slate-400">
            Examples:
          </span>
          {REQUEST_EXAMPLES.map((example) => {
            const active = value.trim() === example.text;
            return (
              <button
                key={example.id}
                type="button"
                onClick={() => onChange(example.text)}
                aria-pressed={active}
                title={example.hint}
                disabled={isLoading}
                className={cn(
                  'rounded-lg border px-2.5 py-1 text-xs font-semibold transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8]',
                  active
                    ? 'border-[#101D35] bg-[#101D35] text-white dark:border-indigo-500 dark:bg-indigo-700'
                    : 'border-[#E5EAF1] bg-[#F7F9FC] text-[#17243A] hover:border-[#4778E8]/50 hover:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700',
                )}
              >
                {example.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={onToggleComparison}
            aria-expanded={showComparison}
            className="inline-flex items-center gap-1 rounded-lg border border-[#E5EAF1] bg-white px-2.5 py-1 text-xs font-semibold text-[#182B49] hover:border-[#4778E8]/50 hover:bg-[#F7F9FC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8] dark:border-slate-700 dark:bg-slate-800 dark:text-indigo-200"
          >
            <BarChart3 className="h-3.5 w-3.5 text-[#4778E8]" aria-hidden="true" />
            Compare sample quality
          </button>
        </div>
      </div>

      <div className="mt-4">
        <textarea
          ref={textareaRef}
          id="project-request-textarea"
          rows={6}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={isLoading}
          aria-describedby="char-counter privacy-notice"
          aria-invalid={errorMessage || isOverLimit ? 'true' : 'false'}
          placeholder="Paste your client's project request here..."
          className={cn(
            'w-full resize-y rounded-xl border bg-[#F7F9FC]/60 px-4 py-3.5 text-sm leading-relaxed text-[#17243A] transition-colors placeholder:text-[#526077]/80 focus:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8] disabled:bg-slate-50 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:bg-slate-950 dark:disabled:bg-slate-900',
            errorMessage || isOverLimit
              ? 'border-[#D65B62] dark:border-rose-500'
              : 'border-[#E5EAF1] focus:border-[#4778E8] dark:border-slate-700',
          )}
        />
      </div>

      <div className="mt-3.5 flex flex-col gap-3 border-t border-[#E5EAF1] pt-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2.5">
            <Switch.Root
              id="redact-contact-switch"
              checked={redactContactInfo}
              onCheckedChange={onRedactChange}
              disabled={isLoading}
              className={cn(
                'relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border border-[#E5EAF1] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8] dark:border-slate-600',
                redactContactInfo
                  ? 'border-[#101D35] bg-[#101D35] dark:border-indigo-500 dark:bg-indigo-600'
                  : 'bg-slate-200 dark:bg-slate-700',
              )}
            >
              <Switch.Thumb
                className={cn(
                  'block h-4 w-4 rounded-full bg-white shadow-xs transition-transform',
                  redactContactInfo ? 'translate-x-5.5' : 'translate-x-1',
                )}
              />
            </Switch.Root>
            <label
              htmlFor="redact-contact-switch"
              className="cursor-pointer text-sm font-medium text-[#17243A] dark:text-slate-200"
            >
              Redact emails and phone numbers
            </label>
          </div>

          <span
            id="char-counter"
            className={cn(
              'text-xs font-semibold tabular-nums',
              isOverLimit
                ? 'text-[#9B232B] dark:text-rose-300'
                : 'text-[#526077] dark:text-slate-300',
            )}
          >
            {charCount}/{MAX_INPUT_CHARS}
            {isOverLimit ? ' (over limit)' : ''}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {value.length > 0 && (
            <button
              type="button"
              onClick={onClear}
              disabled={isLoading}
              className="inline-flex items-center gap-1 rounded-full border border-[#E5EAF1] bg-white px-3.5 py-2 text-sm font-semibold text-[#526077] transition-colors hover:bg-[#F7F9FC] hover:text-[#17243A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8] disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <X className="h-4 w-4" aria-hidden="true" />
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={onSubmit}
            disabled={isLoading || isOverLimit}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#101D35] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-all duration-200 hover:scale-[1.01] hover:bg-[#182B49] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto dark:bg-indigo-700 dark:hover:bg-indigo-600"
          >
            {isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            )}
            {isLoading ? 'Analyzing...' : 'Analyze Request'}
            <kbd className="hidden rounded border border-white/25 bg-white/10 px-1.5 py-0.5 text-[11px] font-normal text-white/90 sm:inline-block">
              Ctrl+Enter
            </kbd>
          </button>
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          aria-label="Validation error"
          aria-live="assertive"
          className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F1C4C7] bg-[#FDF0F1] px-4 py-3 text-sm font-medium text-[#9B232B] dark:border-rose-700 dark:bg-rose-950 dark:text-rose-200"
        >
          <span>{errorMessage}</span>
          {trimmedCount > 0 && !isOverLimit && !isLoading && (
            <button
              type="button"
              onClick={onSubmit}
              className="inline-flex items-center gap-1 rounded-lg border border-[#F1C4C7] bg-white px-2.5 py-1 text-xs font-semibold text-[#9B232B] hover:bg-rose-50 dark:border-rose-700 dark:bg-rose-900 dark:text-rose-100"
            >
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry
            </button>
          )}
        </div>
      )}

      <p
        id="privacy-notice"
        className="mt-3.5 flex items-start gap-2 rounded-xl border border-[#E5EAF1] bg-[#F7F9FC] px-3.5 py-2.5 text-xs leading-relaxed text-[#526077] dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300"
      >
        <ShieldCheck
          className="mt-0.5 h-4 w-4 shrink-0 text-[#16865D] dark:text-emerald-400"
          aria-hidden="true"
        />
        <span>
          <strong className="text-[#17243A] dark:text-slate-100">Privacy notice:</strong> Requests
          are never logged or stored on any server database. Saved history in Previous Requests
          remains solely in your browser&apos;s local storage. With redaction enabled, emails and
          phones are masked locally before leaving your browser.
        </span>
      </p>
    </section>
  );
}
