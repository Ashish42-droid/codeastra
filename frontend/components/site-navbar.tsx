'use client';

import { ArrowRight, History, Menu, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ThemeToggle } from '@/frontend/components/theme-toggle';
import { cn } from '@/frontend/lib/cn';

interface SiteNavbarProps {
  savedRequestCount: number;
  showPreviousRequests: boolean;
  onTogglePreviousRequests: () => void;
  onJumpToAnalyze: () => void;
}

const NAV_LINKS = [
  { href: '#how-it-works', label: 'How it works' },
  { href: '#features', label: 'Features' },
  { href: '#privacy', label: 'Privacy' },
  { href: '#faq', label: 'FAQ' },
] as const;

export function SiteNavbar({
  savedRequestCount,
  showPreviousRequests,
  onTogglePreviousRequests,
  onJumpToAnalyze,
}: SiteNavbarProps) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeAnchor, setActiveAnchor] = useState<string>('');

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 12);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleAnchorClick = (href: string) => {
    setActiveAnchor(href);
    setMobileMenuOpen(false);
  };

  return (
    <header
      className={cn(
        'sticky top-0 z-40 w-full border-b transition-all duration-300 print:hidden',
        scrolled
          ? 'border-[#E5EAF1] bg-white/95 shadow-xs dark:border-slate-800 dark:bg-[#0D1526]/95'
          : 'border-transparent bg-[#F7F9FC]/95 dark:bg-[#090E1A]/95',
      )}
    >
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <a
          href="#top"
          onClick={() => setActiveAnchor('')}
          className="inline-flex items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#4778E8]"
        >
          <svg
            width="34"
            height="34"
            viewBox="0 0 36 36"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect width="36" height="36" rx="9" fill="#101D35" />
            <path
              d="M11 11.5H20.5C22.9853 11.5 25 13.5147 25 16C25 18.4853 22.9853 20.5 20.5 20.5H11V11.5Z"
              stroke="#FFFFFF"
              strokeWidth="2.2"
            />
            <path d="M11 20.5H19.5C21.7091 20.5 23.5 22.2909 23.5 24.5H11V20.5Z" fill="#4778E8" />
            <circle cx="25.5" cy="11.5" r="2.2" fill="#16865D" />
          </svg>
          <span className="text-lg font-bold tracking-tight text-[#101D35] dark:text-white">
            BriefReady
          </span>
        </a>

        <nav aria-label="Main navigation" className="hidden items-center gap-7 lg:flex">
          {NAV_LINKS.map((item) => {
            const isActive = activeAnchor === item.href;
            return (
              <a
                key={item.href}
                href={item.href}
                onClick={() => handleAnchorClick(item.href)}
                className={cn(
                  'relative py-1 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#4778E8]',
                  isActive
                    ? 'text-[#101D35] dark:text-white'
                    : 'text-[#526077] hover:text-[#101D35] dark:text-slate-300 dark:hover:text-white',
                )}
              >
                {item.label}
                <span
                  aria-hidden="true"
                  className={cn(
                    'absolute inset-x-0 -bottom-0.5 h-0.5 rounded-full bg-[#4778E8] transition-transform duration-200',
                    isActive ? 'scale-x-100' : 'scale-x-0',
                  )}
                />
              </a>
            );
          })}
        </nav>

        <div className="hidden items-center gap-2.5 lg:flex">
          <button
            type="button"
            onClick={onTogglePreviousRequests}
            aria-expanded={showPreviousRequests}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EAF1] bg-white px-3 py-2 text-xs font-semibold text-[#17243A] transition-colors hover:border-[#4778E8]/50 hover:bg-[#F7F9FC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
          >
            <History className="h-3.5 w-3.5 text-[#4778E8]" aria-hidden="true" />
            Previous requests ({savedRequestCount})
          </button>

          <ThemeToggle />

          <button
            type="button"
            onClick={onJumpToAnalyze}
            className="group inline-flex items-center gap-2 rounded-full bg-[#101D35] px-4 py-2 text-sm font-semibold text-white shadow-xs transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#182B49] hover:px-5 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8] dark:bg-indigo-700 dark:hover:bg-indigo-600"
          >
            Analyze a Request
            <ArrowRight
              className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </button>
        </div>

        <div className="flex items-center gap-2 lg:hidden">
          <ThemeToggle />
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="inline-flex items-center justify-center rounded-lg border border-[#E5EAF1] bg-white p-2 text-[#17243A] hover:bg-[#F7F9FC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="border-t border-[#E5EAF1] bg-white px-4 py-4 shadow-sm lg:hidden dark:border-slate-800 dark:bg-[#0D1526]">
          <nav aria-label="Mobile navigation" className="flex flex-col space-y-2">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => handleAnchorClick(item.href)}
                className="rounded-lg px-3 py-2 text-sm font-medium text-[#17243A] hover:bg-[#F7F9FC] dark:text-slate-100 dark:hover:bg-slate-800"
              >
                {item.label}
              </a>
            ))}
          </nav>
          <div className="mt-4 flex flex-col gap-2 border-t border-[#E5EAF1] pt-3 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                onTogglePreviousRequests();
                setMobileMenuOpen(false);
              }}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#E5EAF1] bg-[#F7F9FC] px-3 py-2 text-xs font-semibold text-[#17243A] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <History className="h-3.5 w-3.5 text-[#4778E8]" aria-hidden="true" />
              Previous requests ({savedRequestCount})
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onJumpToAnalyze();
              }}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#101D35] px-4 py-2.5 text-sm font-semibold text-white dark:bg-indigo-700"
            >
              Analyze a Request
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
