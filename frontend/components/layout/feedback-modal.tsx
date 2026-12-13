'use client';

import { Bug, CheckCircle2, Copy, Loader2, Mail, Send, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { FeedbackCategory, FeedbackResponse } from '@/lib/api/brief-contract';
import { describeFetchFailure, getFeedbackEndpoint } from '@/lib/api/client';
import { cn } from '@/lib/utils/cn';

interface FeedbackModalProps {
  open: boolean;
  onClose: () => void;
  pageContext?: string;
  onNotify?: ((message: string) => void) | undefined;
}

const CATEGORIES: ReadonlyArray<{ id: FeedbackCategory; label: string }> = [
  { id: 'bug', label: 'Bug' },
  { id: 'ux', label: 'UX' },
  { id: 'feature', label: 'Feature' },
  { id: 'other', label: 'Other' },
];

export function FeedbackModal({
  open,
  onClose,
  pageContext = 'workspace',
  onNotify,
}: FeedbackModalProps) {
  const [category, setCategory] = useState<FeedbackCategory>('bug');
  const [message, setMessage] = useState('');
  const [replyEmail, setReplyEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<FeedbackResponse | null>(null);
  const [lastSubmittedMessage, setLastSubmittedMessage] = useState('');
  const submittingRef = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const timer = setTimeout(() => textareaRef.current?.focus(), 40);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  const trimmedLen = message.trim().length;
  const canSubmit = !submitting && trimmedLen >= 10 && trimmedLen <= 1500;

  const handleResetAndClose = () => {
    setError(null);
    setResult(null);
    onClose();
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canSubmit || submittingRef.current) {
      if (trimmedLen < 10) {
        setError('Please enter at least 10 characters describing the issue or feedback.');
      }
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    setError(null);

    const primaryEndpoint = getFeedbackEndpoint();
    const submittedText = message.trim();
    const payloadJson = JSON.stringify({
      category,
      message: submittedText,
      ...(replyEmail.trim() ? { replyEmail: replyEmail.trim() } : {}),
      pageContext,
    });

    try {
      let response = await fetch(primaryEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payloadJson,
      }).catch(() => null);

      if (
        (!response || response.status === 404 || response.status >= 500) &&
        primaryEndpoint !== '/api/feedback'
      ) {
        response = await fetch('/api/feedback', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payloadJson,
        });
      }

      if (!response) {
        throw new TypeError('Failed to fetch');
      }

      const data = (await response.json().catch(() => null)) as
        (FeedbackResponse & { error?: string }) | { error?: string } | null;

      if (!response.ok || !data || !('ok' in data) || !data.ok) {
        throw new Error(data?.error ?? 'Could not submit issue report.');
      }
      setLastSubmittedMessage(submittedText);
      setResult(data);
      setMessage('');
      onNotify?.(`Recorded issue ${data.ticketId} (${data.recipient}).`);
    } catch (err) {
      setError(describeFetchFailure(err, primaryEndpoint));
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleCopyDraft = async () => {
    const draft = `[BriefReady ${category.toUpperCase()}] Ticket ${result?.ticketId ?? ''}\nTo: ${result?.recipient ?? 'xyzmishra220@gmail.com'}\n${replyEmail.trim() ? `Reply: ${replyEmail.trim()}\n` : ''}\n${lastSubmittedMessage || message.trim() || 'Issue recorded via BriefReady.'}`;
    try {
      await navigator.clipboard.writeText(draft);
      onNotify?.('Copied issue draft to clipboard.');
    } catch {
      onNotify?.('Clipboard unavailable.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="feedback-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/60 p-4 backdrop-blur-[2px] print:hidden"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          handleResetAndClose();
        }
      }}
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#E2E5EB] bg-white p-5 shadow-xl sm:p-6 dark:border-[#1F2937] dark:bg-[#11161F]">
        <div className="flex items-start justify-between gap-3 border-b border-[#E2E5EB] pb-3.5 dark:border-[#1F2937]">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#99D5D9] bg-[#E6F4F4] text-[#0D5C63] dark:border-[#0D5C63] dark:bg-[#0D5C63]/30 dark:text-[#2DD4BF]">
              <Bug className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="feedback-modal-title"
                className="text-base font-bold text-[#0F172A] dark:text-[#F8FAFC]"
              >
                Report Issue or Feedback
              </h2>
              <p className="text-xs text-[#475569] dark:text-[#CBD5E1]">
                Routes directly to <code>xyzmishra220@gmail.com</code>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleResetAndClose}
            aria-label="Close issue report modal"
            className="rounded-lg border border-[#E2E5EB] bg-[#FAF9F5] p-1.5 text-[#475569] hover:text-[#0F172A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:border-[#1F2937] dark:bg-[#161C28] dark:text-[#CBD5E1]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {result ? (
          <div className="mt-4 space-y-4">
            <div className="rounded-xl border border-[#B7DFCE] bg-[#E7F5EF] p-4 text-xs text-[#0E5E41] dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200">
              <p className="inline-flex items-center gap-1.5 text-sm font-bold">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                {result.mode === 'email'
                  ? `Email dispatched to ${result.recipient}`
                  : `Ticket ${result.ticketId} recorded for ${result.recipient}`}
              </p>
              <p className="mt-1">
                {result.mode === 'email'
                  ? `Reference ID: ${result.ticketId}. Thank you for helping tighten BriefReady.`
                  : 'No server mail provider key is active in this environment — open your email client below in 1 click to send directly.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              {result.mode === 'mailto-fallback' && result.mailtoUrl && (
                <a
                  href={result.mailtoUrl}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#0D5C63] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A464C]"
                >
                  <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                  Open Email Client ({result.recipient})
                </a>
              )}
              <button
                type="button"
                onClick={() => void handleCopyDraft()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E5EB] bg-[#FAF9F5] px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#1F2937] dark:bg-[#161C28] dark:text-[#F8FAFC]"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Copy Issue Draft
              </button>
              <button
                type="button"
                onClick={handleResetAndClose}
                className="inline-flex items-center rounded-full bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white dark:bg-[#1F2937]"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div>
              <span className="block text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                Category
              </span>
              <div
                role="group"
                aria-label="Issue category"
                className="mt-1.5 grid grid-cols-4 gap-2"
              >
                {CATEGORIES.map((item) => {
                  const active = category === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setCategory(item.id)}
                      className={cn(
                        'rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63]',
                        active
                          ? 'border-[#0F172A] bg-[#0F172A] text-white dark:border-[#0D5C63] dark:bg-[#0D5C63]'
                          : 'border-[#E2E5EB] bg-[#FAF9F5] text-[#475569] hover:text-[#0F172A] dark:border-[#1F2937] dark:bg-[#161C28] dark:text-[#CBD5E1]',
                      )}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs">
                <label
                  htmlFor="feedback-message-input"
                  className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]"
                >
                  What happened or what would help?
                </label>
                <span className="font-mono text-[11px] text-[#475569] dark:text-[#CBD5E1]">
                  {trimmedLen}/1500
                </span>
              </div>
              <textarea
                ref={textareaRef}
                id="feedback-message-input"
                rows={4}
                value={message}
                maxLength={1500}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Describe the bug, edge case, or UI fix (10–1500 chars)..."
                className="mt-1.5 w-full rounded-xl border border-[#E2E5EB] bg-[#FAF9F5] px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#475569] focus-visible:border-[#0D5C63] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:border-[#1F2937] dark:bg-[#0A0D12] dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8]"
              />
            </div>

            <div>
              <label
                htmlFor="feedback-reply-email"
                className="block text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]"
              >
                Reply email (optional)
              </label>
              <input
                id="feedback-reply-email"
                type="email"
                value={replyEmail}
                maxLength={120}
                onChange={(e) => setReplyEmail(e.target.value)}
                placeholder="you@studio.com"
                className="mt-1.5 w-full rounded-xl border border-[#E2E5EB] bg-[#FAF9F5] px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#475569] focus-visible:border-[#0D5C63] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:border-[#1F2937] dark:bg-[#0A0D12] dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8]"
              />
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-lg border border-[#F1C4C7] bg-[#FDF0F1] px-3 py-2 text-xs font-semibold text-[#9B232B] dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200"
              >
                {error}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={handleResetAndClose}
                className="rounded-lg border border-[#E2E5EB] bg-white px-3.5 py-2 text-xs font-semibold text-[#475569] hover:text-[#0F172A] dark:border-[#1F2937] dark:bg-[#161C28] dark:text-[#CBD5E1]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0D5C63] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0A464C] disabled:opacity-50"
              >
                {submitting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {submitting ? 'Sending...' : 'Submit Report'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
