'use client';

import * as Switch from '@radix-ui/react-switch';
import {
  BarChart3,
  FileText,
  Loader2,
  RotateCw,
  Scissors,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { importRequestFile, type DocumentImportResult } from '@/lib/document-import';
import { REQUEST_EXAMPLES } from '@/lib/examples';
import { MAX_INPUT_CHARS } from '@/lib/brief-contract';
import { redactSensitiveInfo } from '@/lib/redact';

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
  onNotify?: (message: string) => void;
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
  onNotify,
}: RequestInputPanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isImportingFile, setIsImportingFile] = useState(false);
  const [importNotice, setImportNotice] = useState<DocumentImportResult | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const charCount = value.length;
  const trimmedCount = value.trim().length;
  const isOverLimit = trimmedCount > MAX_INPUT_CHARS;

  const redactionPreview = useMemo(() => {
    if (!redactContactInfo || value.length === 0) {
      return null;
    }
    return redactSensitiveInfo(value);
  }, [redactContactInfo, value]);

  const detectedMaskTotal =
    (redactionPreview?.emailsRedacted ?? 0) + (redactionPreview?.phonesRedacted ?? 0);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault();
      if (!isLoading) {
        onSubmit();
      }
    }
  };

  const handleProcessFile = async (file: File | undefined) => {
    if (!file || isLoading) {
      return;
    }
    setImportError(null);
    setImportNotice(null);
    setIsImportingFile(true);
    try {
      const result = await importRequestFile(file);
      onChange(result.text);
      setImportNotice(result);
      onNotify?.(`Imported ${result.fileName} (${result.charCount.toLocaleString()} chars).`);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Unable to extract text from this file.');
    } finally {
      setIsImportingFile(false);
    }
  };

  const handleFileInputChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    await handleProcessFile(file);
  };

  const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    if (isLoading) {
      return;
    }
    if (event.dataTransfer.types.includes('Files')) {
      event.preventDefault();
      setIsDraggingFile(true);
    }
  };

  const handleDragLeave = (event: React.DragEvent<HTMLDivElement>) => {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) {
      return;
    }
    setIsDraggingFile(false);
  };

  const handleDrop = async (event: React.DragEvent<HTMLDivElement>) => {
    setIsDraggingFile(false);
    if (isLoading) {
      return;
    }
    const file = event.dataTransfer.files[0];
    if (!file) {
      return;
    }
    event.preventDefault();
    await handleProcessFile(file);
  };

  const handleTrimToLimit = () => {
    const trimmed = value.trim().slice(0, MAX_INPUT_CHARS).trimEnd();
    onChange(trimmed);
    if (importNotice) {
      setImportNotice({
        ...importNotice,
        text: trimmed,
        charCount: trimmed.length,
        exceedsLimit: false,
      });
    }
    onNotify?.(`Trimmed imported text to ${MAX_INPUT_CHARS.toLocaleString()} characters.`);
  };

  return (
    <section
      aria-label="Project request input"
      className="rounded-2xl border border-[#E5EAF1] bg-white p-4 shadow-[0_6px_28px_-14px_rgba(16,29,53,0.1)] transition-all duration-200 hover:border-[#CFD8E6] sm:p-7 dark:border-slate-800 dark:bg-[#101829] dark:hover:border-slate-700 print:hidden"
    >
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <label
            id="input-heading"
            htmlFor="project-request-textarea"
            className="block text-xl font-bold tracking-tight text-[#101D35] dark:text-white"
          >
            Analyze a Project Request
          </label>
          <p className="mt-1 text-sm text-[#526077] dark:text-slate-300">
            Paste one client email, WhatsApp/Slack thread, or drop a <code>.txt</code>,{' '}
            <code>.md</code>, <code>.eml</code>, <code>.docx</code>, or <code>.pdf</code> file.
          </p>
        </div>

        {/* Compact horizontal-scroll chip bar on mobile so the textarea stays above the fold */}
        <div
          className="flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0"
          role="group"
          aria-label="Sample inputs and file import"
        >
          <span className="shrink-0 text-xs font-semibold text-[#526077] dark:text-slate-400">
            Examples:
          </span>
          {REQUEST_EXAMPLES.map((example) => {
            const active = value.trim() === example.text;
            return (
              <button
                key={example.id}
                type="button"
                onClick={() => {
                  onChange(example.text);
                  setImportNotice(null);
                  setImportError(null);
                }}
                aria-pressed={active}
                title={example.hint}
                disabled={isLoading}
                className={cn(
                  'shrink-0 rounded-lg border px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8]',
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
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#E5EAF1] bg-white px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-[#182B49] hover:border-[#4778E8]/50 hover:bg-[#F7F9FC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8] dark:border-slate-700 dark:bg-slate-800 dark:text-indigo-200"
          >
            <BarChart3 className="h-3.5 w-3.5 text-[#4778E8]" aria-hidden="true" />
            Compare sample quality
          </button>
        </div>
      </div>

      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={cn(
          'relative mt-3.5 rounded-xl border transition-colors',
          isDraggingFile
            ? 'border-dashed border-[#2856BD] bg-[#EEF3FD]/70 dark:border-indigo-400 dark:bg-indigo-950/40'
            : 'border-transparent',
        )}
      >
        <input
          ref={fileInputRef}
          type="file"
          aria-label="Import brief document file"
          accept=".txt,.md,.markdown,.eml,.csv,.json,.docx,.pdf"
          onChange={handleFileInputChange}
          className="sr-only"
        />

        <textarea
          ref={textareaRef}
          id="project-request-textarea"
          rows={6}
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            if (importError) {
              setImportError(null);
            }
          }}
          onKeyDown={handleKeyDown}
          disabled={isLoading || isImportingFile}
          aria-describedby="char-counter privacy-notice"
          aria-invalid={errorMessage || isOverLimit || importError ? 'true' : 'false'}
          placeholder="Paste your client's project request here, or drag & drop a .txt, .md, .eml, .docx, or .pdf file..."
          className={cn(
            'w-full resize-y rounded-xl border bg-[#F7F9FC]/60 px-4 py-3.5 text-sm leading-relaxed text-[#17243A] transition-colors placeholder:text-[#526077]/80 focus:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8] disabled:bg-slate-50 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:bg-slate-950 dark:disabled:bg-slate-900',
            errorMessage || isOverLimit || importError
              ? 'border-[#D65B62] dark:border-rose-500'
              : 'border-[#E5EAF1] focus:border-[#4778E8] dark:border-slate-700',
          )}
        />

        {isDraggingFile && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-xl bg-[#EEF3FD]/85 text-sm font-semibold text-[#101D35] dark:bg-slate-900/90 dark:text-indigo-200">
            Drop document to extract text locally in your browser
          </div>
        )}
      </div>

      {(importNotice || importError || isImportingFile) && (
        <div
          className={cn(
            'mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs',
            importError
              ? 'border-[#F1C4C7] bg-[#FDF0F1] font-medium text-[#9B232B] dark:border-rose-700 dark:bg-rose-950 dark:text-rose-200'
              : 'border-[#E5EAF1] bg-[#F7F9FC] text-[#17243A] dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200',
          )}
          role={importError ? 'alert' : 'status'}
        >
          {isImportingFile ? (
            <span className="inline-flex items-center gap-2 font-medium">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#4778E8]" aria-hidden="true" />
              Extracting document text locally inside your browser...
            </span>
          ) : importError ? (
            <>
              <span>{importError}</span>
              <button
                type="button"
                onClick={() => setImportError(null)}
                className="font-semibold underline hover:no-underline"
              >
                Dismiss
              </button>
            </>
          ) : importNotice ? (
            <>
              <span className="inline-flex items-center gap-1.5">
                <FileText className="h-3.5 w-3.5 text-[#2856BD] dark:text-indigo-300" />
                Imported <strong>{importNotice.fileName}</strong>
                {importNotice.pageCount ? ` (${importNotice.pageCount} pages)` : ''} —{' '}
                {importNotice.charCount.toLocaleString()} chars locally.
                {isOverLimit && ' Exceeds the 6,000-character limit.'}
              </span>
              <div className="flex items-center gap-2">
                {isOverLimit && (
                  <button
                    type="button"
                    onClick={handleTrimToLimit}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#F2D59B] bg-[#FEF7E7] px-2.5 py-1 font-semibold text-[#85580A] hover:bg-[#FCECC8] dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200"
                  >
                    <Scissors className="h-3 w-3" aria-hidden="true" />
                    Trim to 6,000 chars
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setImportNotice(null)}
                  className="font-semibold text-[#526077] hover:text-[#17243A] dark:text-slate-400 dark:hover:text-white"
                >
                  Dismiss
                </button>
              </div>
            </>
          ) : null}
        </div>
      )}

      <div className="mt-3.5 flex flex-col gap-3 border-t border-[#E5EAF1] pt-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-3">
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

          {redactionPreview && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={cn(
                  'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold',
                  detectedMaskTotal > 0
                    ? 'border-[#B7DFCE] bg-[#E7F5EF] text-[#0E5E41] dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-200'
                    : 'border-[#E5EAF1] bg-[#F7F9FC] text-[#526077] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
                )}
              >
                {detectedMaskTotal > 0
                  ? `Will mask ${redactionPreview.emailsRedacted} email${redactionPreview.emailsRedacted === 1 ? '' : 's'}, ${redactionPreview.phonesRedacted} phone${redactionPreview.phonesRedacted === 1 ? '' : 's'}`
                  : 'No emails or phones detected'}
              </span>
              {detectedMaskTotal > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onChange(redactionPreview.text);
                    onNotify?.('Applied local email/phone masking in editor.');
                  }}
                  disabled={isLoading}
                  className="rounded-lg border border-[#E5EAF1] bg-white px-2 py-0.5 text-xs font-semibold text-[#182B49] hover:bg-[#F7F9FC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8] dark:border-slate-700 dark:bg-slate-800 dark:text-indigo-200"
                >
                  Mask in editor
                </button>
              )}
            </div>
          )}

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

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isLoading || isImportingFile}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E5EAF1] bg-white px-3.5 py-2 text-xs font-semibold text-[#17243A] transition-colors hover:bg-[#F7F9FC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8] disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Import file
          </button>

          {value.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setImportNotice(null);
                setImportError(null);
                onClear();
              }}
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
            disabled={isLoading || isImportingFile || isOverLimit}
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
          <strong className="text-[#17243A] dark:text-slate-100">Privacy notice:</strong> Imported
          files are read locally in your browser; requests are never logged or stored on any server
          database. Saved history remains solely in browser local storage.
        </span>
      </p>
    </section>
  );
}
