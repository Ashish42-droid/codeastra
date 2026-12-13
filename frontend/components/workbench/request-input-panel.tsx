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
import { cn } from '@/lib/utils/cn';
import {
  importMultipleRequestFiles,
  type DocumentImportResult,
} from '@/lib/import/document-import';
import { REQUEST_EXAMPLES } from '@/lib/import/examples';
import {
  MAX_IMPORT_FILES,
  MAX_INPUT_CHARS,
  MAX_SOURCE_CHUNKS,
  type SourceChunkInput,
} from '@/lib/api/brief-contract';
import { redactSensitiveInfo } from '@/lib/import/redact';

interface RequestInputPanelProps {
  value: string;
  onChange: (next: string) => void;
  importedChunks: readonly SourceChunkInput[];
  onImportedChunksChange: (chunks: SourceChunkInput[]) => void;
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
  importedChunks,
  onImportedChunksChange,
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
  const [importedDocs, setImportedDocs] = useState<DocumentImportResult[]>([]);
  const [importError, setImportError] = useState<string | null>(null);

  const charCount = value.length;
  const trimmedCount = value.trim().length;
  const isOverLimit = trimmedCount > MAX_INPUT_CHARS;
  const isOverChunkLimit = importedChunks.length > MAX_SOURCE_CHUNKS;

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

  const syncDocsToChunksAndText = (docs: DocumentImportResult[]) => {
    const nextChunks: SourceChunkInput[] = [];
    for (const doc of docs) {
      for (const chunk of doc.chunks) {
        nextChunks.push({
          ...chunk,
          order: nextChunks.length,
        });
      }
    }
    setImportedDocs(docs);
    onImportedChunksChange(nextChunks);
    onChange(nextChunks.map((c) => c.text).join('\n\n'));
  };

  const handleProcessFiles = async (files: FileList | readonly File[] | null | undefined) => {
    if (!files || files.length === 0 || isLoading) {
      return;
    }
    setImportError(null);
    setIsImportingFile(true);
    try {
      const result = await importMultipleRequestFiles(files, importedDocs.length);
      const nextDocs = [...importedDocs, ...result.documents];
      if (nextDocs.length > MAX_IMPORT_FILES) {
        throw new Error(`You can import at most ${MAX_IMPORT_FILES} files per analysis.`);
      }
      syncDocsToChunksAndText(nextDocs);
      const totalChars = nextDocs.reduce((sum, d) => sum + d.charCount, 0);
      onNotify?.(
        `Imported ${result.documents.length} file${result.documents.length === 1 ? '' : 's'} (${totalChars.toLocaleString()} chars locally).`,
      );
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Unable to extract text from file(s).');
    } finally {
      setIsImportingFile(false);
    }
  };

  const handleRemoveImportedDoc = (idxToRemove: number) => {
    const nextDocs = importedDocs.filter((_, idx) => idx !== idxToRemove);
    setImportError(null);
    syncDocsToChunksAndText(nextDocs);
  };

  const handleFileInputChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files ? Array.from(event.target.files) : [];
    event.target.value = '';
    await handleProcessFiles(files);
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
    const files = event.dataTransfer.files;
    if (!files || files.length === 0) {
      return;
    }
    event.preventDefault();
    await handleProcessFiles(files);
  };

  const handleTrimToLimit = () => {
    const trimmed = value.trim().slice(0, MAX_INPUT_CHARS).trimEnd();
    onChange(trimmed);
    onImportedChunksChange([]);
    onNotify?.(`Trimmed imported text to ${MAX_INPUT_CHARS.toLocaleString()} characters.`);
  };

  return (
    <section
      aria-label="Project request input"
      className="rounded-2xl border border-[#E2E5EB] bg-white p-4 shadow-[0_8px_28px_-16px_rgba(15,23,42,0.12)] transition-all duration-200 hover:border-[#CBD5E1] sm:p-6 dark:border-[#1F2937] dark:bg-[#11161F] dark:hover:border-slate-700 print:hidden"
    >
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <label
            id="input-heading"
            htmlFor="project-request-textarea"
            className="block text-xl font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]"
          >
            Analyze a Project Request
          </label>
          <p className="mt-1 text-xs font-medium text-[#475569] sm:text-sm dark:text-[#CBD5E1]">
            Paste an email/chat thread or drop up to {MAX_IMPORT_FILES} <code>.txt</code>,{' '}
            <code>.md</code>, <code>.eml</code>, <code>.docx</code>, or <code>.pdf</code> files.
          </p>
        </div>

        <div
          className="flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0"
          role="group"
          aria-label="Sample inputs and file import"
        >
          <span className="shrink-0 text-xs font-semibold text-[#475569] dark:text-[#CBD5E1]">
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
                  setImportedDocs([]);
                  onImportedChunksChange([]);
                  setImportError(null);
                }}
                aria-pressed={active}
                title={example.hint}
                disabled={isLoading}
                className={cn(
                  'shrink-0 rounded-lg border px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-all active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63]',
                  active
                    ? 'border-[#0F172A] bg-[#0F172A] text-white dark:border-[#0D5C63] dark:bg-[#0D5C63]'
                    : 'border-[#E2E5EB] bg-[#FAF9F5] text-[#0F172A] hover:border-[#0D5C63]/50 hover:bg-white dark:border-[#1F2937] dark:bg-[#161C28] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/50',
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
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#E2E5EB] bg-white px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-[#0F172A] hover:border-[#0D5C63]/50 hover:bg-[#FAF9F5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:border-[#1F2937] dark:bg-[#161C28] dark:text-[#2DD4BF]"
          >
            <BarChart3
              className="h-3.5 w-3.5 text-[#0D5C63] dark:text-[#2DD4BF]"
              aria-hidden="true"
            />
            Compare sample quality
          </button>
        </div>
      </div>

      {REQUEST_EXAMPLES.find((ex) => value.trim() === ex.text) && (
        <p
          data-active-preset-hint="true"
          className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-[#99D5D9] bg-[#E6F4F4]/60 px-2.5 py-1 text-xs font-medium text-[#0D5C63] dark:border-[#0D5C63] dark:bg-[#0D5C63]/20 dark:text-[#2DD4BF]"
        >
          <span>
            <strong>Preset active:</strong>{' '}
            {REQUEST_EXAMPLES.find((ex) => value.trim() === ex.text)?.hint}
          </span>
        </p>
      )}

      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={cn(
          'relative mt-3.5 rounded-xl border transition-all duration-200',
          isDraggingFile
            ? '-translate-y-0.5 scale-[1.006] border-dashed border-[#0D5C63] bg-[#E6F4F4]/70 shadow-md dark:border-[#2DD4BF] dark:bg-[#0D5C63]/20'
            : 'border-transparent',
        )}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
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
            if (importedChunks.length > 0) {
              onImportedChunksChange([]);
              setImportedDocs([]);
            }
            if (importError) {
              setImportError(null);
            }
          }}
          onKeyDown={handleKeyDown}
          disabled={isLoading || isImportingFile}
          aria-describedby="char-counter privacy-notice"
          aria-invalid={
            errorMessage || isOverLimit || isOverChunkLimit || importError ? 'true' : 'false'
          }
          placeholder="Paste a request or chat/email thread, or drop up to 5 .txt, .md, .eml, .docx, or .pdf files..."
          className={cn(
            'w-full resize-y rounded-xl border bg-[#FAF9F5]/70 px-4 py-3.5 text-sm leading-relaxed text-[#0F172A] transition-colors placeholder:text-[#475569]/80 focus:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] disabled:bg-slate-50 dark:bg-[#0A0D12] dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8] dark:focus:bg-[#0A0D12] dark:disabled:bg-[#11161F]',
            errorMessage || isOverLimit || isOverChunkLimit || importError
              ? 'border-[#D65B62] dark:border-rose-500'
              : 'border-[#E2E5EB] focus:border-[#0D5C63] dark:border-[#1F2937] dark:focus:border-[#2DD4BF]',
          )}
        />

        {isDraggingFile && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-xl bg-[#E6F4F4]/90 text-sm font-semibold text-[#0D5C63] dark:bg-[#11161F]/90 dark:text-[#2DD4BF]">
            Drop up to {MAX_IMPORT_FILES} documents to extract pages &amp; sections locally
          </div>
        )}
      </div>

      {(importedDocs.length > 0 || importError || isImportingFile || isOverChunkLimit) && (
        <div
          className={cn(
            'mt-2.5 flex flex-col gap-2 rounded-xl border px-3.5 py-2.5 text-xs',
            importError || isOverChunkLimit
              ? 'border-[#F1C4C7] bg-[#FDF0F1] font-medium text-[#9B232B] dark:border-rose-700 dark:bg-rose-950 dark:text-rose-200'
              : 'border-[#E2E5EB] bg-[#FAF9F5] text-[#0F172A] dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200',
          )}
          role={importError || isOverChunkLimit ? 'alert' : 'status'}
        >
          {isImportingFile ? (
            <span className="inline-flex items-center gap-2 font-medium">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0D5C63]" aria-hidden="true" />
              Extracting document pages & sections locally inside your browser...
            </span>
          ) : importError ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>{importError}</span>
              <button
                type="button"
                onClick={() => setImportError(null)}
                className="font-semibold underline hover:no-underline"
              >
                Dismiss
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <FileText className="h-3.5 w-3.5 text-[#0D5C63] dark:text-[#5EEAD4]" />
                  {importedDocs.length} file{importedDocs.length === 1 ? '' : 's'} ·{' '}
                  {importedChunks.length} provenance chunk{importedChunks.length === 1 ? '' : 's'}
                  {isOverLimit &&
                    ` — exceeds ${MAX_INPUT_CHARS.toLocaleString('en-US')}-char limit.`}
                  {isOverChunkLimit &&
                    ` — exceeds ${MAX_SOURCE_CHUNKS}-chunk limit (${importedChunks.length} chunks).`}
                </span>
                <div className="flex items-center gap-2">
                  {isOverLimit && (
                    <button
                      type="button"
                      onClick={handleTrimToLimit}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#F2D59B] bg-[#FEF7E7] px-2.5 py-1 font-semibold text-[#85580A] hover:bg-[#FCECC8] dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200"
                    >
                      <Scissors className="h-3 w-3" aria-hidden="true" />
                      Trim to {MAX_INPUT_CHARS.toLocaleString('en-US')} chars
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setImportedDocs([]);
                      onImportedChunksChange([]);
                    }}
                    className="font-semibold text-[#475569] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-white"
                  >
                    Detach files
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {importedDocs.map((doc, idx) => (
                  <span
                    key={`${doc.fileName}-${idx}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E5EB] bg-white px-2.5 py-1 text-[11px] font-medium text-[#0F172A] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <span>
                      {doc.fileName} (
                      {doc.pageCount
                        ? `${doc.pageCount}p`
                        : `${doc.chunks.length} ${doc.chunks.length === 1 ? 'part' : 'parts'}`}
                      , {doc.charCount.toLocaleString()} chars)
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveImportedDoc(idx)}
                      aria-label={`Remove ${doc.fileName}`}
                      className="rounded p-0.5 text-[#475569] hover:bg-[#FDF0F1] hover:text-[#9B232B] dark:text-slate-400"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      <div className="mt-3.5 flex flex-col gap-3 border-t border-[#E2E5EB] pt-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2.5">
            <Switch.Root
              id="redact-contact-switch"
              checked={redactContactInfo}
              onCheckedChange={onRedactChange}
              disabled={isLoading}
              className={cn(
                'relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border border-[#E2E5EB] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:border-[#1F2937]',
                redactContactInfo
                  ? 'border-[#0F172A] bg-[#0F172A] dark:border-[#0D5C63] dark:bg-[#0D5C63]'
                  : 'bg-slate-200 dark:bg-[#1F2937]',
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
              className="cursor-pointer text-sm font-medium text-[#0F172A] dark:text-slate-200"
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
                    : 'border-[#E2E5EB] bg-[#FAF9F5] text-[#475569] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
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
                  className="rounded-lg border border-[#E2E5EB] bg-white px-2 py-0.5 text-xs font-semibold text-[#0F172A] hover:bg-[#FAF9F5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:border-slate-700 dark:bg-slate-800 dark:text-[#5EEAD4]"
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
                : 'text-[#475569] dark:text-slate-300',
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
            disabled={isLoading || isImportingFile || importedDocs.length >= MAX_IMPORT_FILES}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E5EB] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#FAF9F5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] disabled:opacity-50 dark:border-[#1F2937] dark:bg-[#161C28] dark:text-[#F8FAFC] dark:hover:bg-[#1F2937]"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Import files ({importedDocs.length}/{MAX_IMPORT_FILES})
          </button>

          {value.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setImportedDocs([]);
                onImportedChunksChange([]);
                setImportError(null);
                onClear();
              }}
              disabled={isLoading}
              className="inline-flex items-center gap-1 rounded-full border border-[#E2E5EB] bg-white px-3.5 py-2 text-sm font-semibold text-[#475569] transition-colors hover:bg-[#FAF9F5] hover:text-[#0F172A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] disabled:opacity-50 dark:border-[#1F2937] dark:bg-[#161C28] dark:text-[#CBD5E1] dark:hover:bg-[#1F2937]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={onSubmit}
            disabled={isLoading || isImportingFile || isOverLimit || isOverChunkLimit}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#0F172A] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-all duration-200 hover:bg-[#1E293B] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto dark:bg-[#0D5C63] dark:hover:bg-[#0F766E] dark:focus-visible:outline-[#2DD4BF]"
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
          {trimmedCount > 0 && !isOverLimit && !isOverChunkLimit && !isLoading && (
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
        className="mt-3 flex items-center gap-2 rounded-xl border border-[#E2E5EB] bg-[#FAF9F5] px-3.5 py-2 text-xs text-[#475569] dark:border-[#1F2937] dark:bg-[#161C28] dark:text-[#CBD5E1]"
      >
        <ShieldCheck
          className="h-4 w-4 shrink-0 text-[#16865D] dark:text-[#2DD4BF]"
          aria-hidden="true"
        />
        <span>
          <strong className="text-[#0F172A] dark:text-[#F8FAFC]">Local privacy:</strong> Files are
          parsed in-browser; zero request DB storage; history stays in localStorage.
        </span>
      </p>
    </section>
  );
}
