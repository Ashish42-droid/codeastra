import { AlertTriangle, CheckCircle2, HelpCircle } from 'lucide-react';
import { cn } from '@/frontend/lib/cn';
import type { Label, QuestionPriority } from '@/backend/schemas/brief';

interface StatusBadgeProps {
  label: Label;
  className?: string;
}

export function StatusBadge({ label, className }: StatusBadgeProps) {
  if (label === 'Confirmed') {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full border border-[#B7DFCE] bg-[#E7F5EF] px-2.5 py-0.5 text-xs font-semibold text-[#0E5E41] dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-200',
          className,
        )}
      >
        <CheckCircle2
          className="h-3.5 w-3.5 shrink-0 text-[#16865D] dark:text-emerald-400"
          aria-hidden="true"
        />
        Confirmed
      </span>
    );
  }

  if (label === 'Unclear') {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full border border-[#F2D59B] bg-[#FEF7E7] px-2.5 py-0.5 text-xs font-semibold text-[#85580A] dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200',
          className,
        )}
      >
        <AlertTriangle
          className="h-3.5 w-3.5 shrink-0 text-[#C58A25] dark:text-amber-400"
          aria-hidden="true"
        />
        Unclear
      </span>
    );
  }

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border border-[#F1C4C7] bg-[#FDF0F1] px-2.5 py-0.5 text-xs font-semibold text-[#9B232B] dark:border-rose-700 dark:bg-rose-950 dark:text-rose-200',
        className,
      )}
    >
      <HelpCircle
        className="h-3.5 w-3.5 shrink-0 text-[#D65B62] dark:text-rose-400"
        aria-hidden="true"
      />
      Missing
    </span>
  );
}

interface PriorityBadgeProps {
  priority: QuestionPriority;
  className?: string;
}

export function PriorityBadge({ priority, className }: PriorityBadgeProps) {
  const palette =
    priority === 'High'
      ? 'border-[#F1C4C7] bg-[#FDF0F1] text-[#9B232B] dark:border-rose-700 dark:bg-rose-950 dark:text-rose-200'
      : priority === 'Medium'
        ? 'border-[#F2D59B] bg-[#FEF7E7] text-[#85580A] dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200'
        : 'border-[#E5EAF1] bg-[#F7F9FC] text-[#17243A] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100';

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold',
        palette,
        className,
      )}
    >
      {priority} priority
    </span>
  );
}
