import { cn } from '@/lib/utils/cn';

interface BriefReadyLogoProps {
  size?: number;
  variant?: 'default' | 'print';
  className?: string;
}

/**
 * Custom geometric BriefReady emblem: architectural left frame, precision folded brief sheet,
 * and teal verification notch — crisp from 16px favicon to A4 print header.
 */
export function BriefReadyLogo({ size = 32, variant = 'default', className }: BriefReadyLogoProps) {
  const isPrint = variant === 'print';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={cn('shrink-0', className)}
    >
      <rect
        x="1"
        y="1"
        width="34"
        height="34"
        rx="8"
        fill={isPrint ? '#FFFFFF' : '#0F172A'}
        stroke={isPrint ? '#0F172A' : '#1E293B'}
        strokeWidth="1.5"
      />
      {/* Left architectural alignment rail */}
      <path
        d="M8.5 9V27"
        stroke={isPrint ? '#0F172A' : '#2DD4BF'}
        strokeWidth="2"
        strokeLinecap="round"
      />
      {/* Precision folded brief sheet with dog-ear corner */}
      <path
        d="M12.5 9H22L27.5 14.5V27H12.5V9Z"
        fill={isPrint ? '#FAF9F5' : '#11161F'}
        stroke={isPrint ? '#0F172A' : '#F8FAFC'}
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      {/* Folded corner notch */}
      <path
        d="M22 9V14.5H27.5"
        fill={isPrint ? '#E2E5EB' : '#0D5C63'}
        stroke={isPrint ? '#0F172A' : '#F8FAFC'}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {/* Evidence quote lines + verified seal bar */}
      <path
        d="M16 17.5H24M16 21.5H21"
        stroke={isPrint ? '#475569' : '#CBD5E1'}
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <circle cx="24" cy="21.5" r="2.2" fill={isPrint ? '#0D5C63' : '#16865D'} />
    </svg>
  );
}
