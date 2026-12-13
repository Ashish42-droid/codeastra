'use client';

import { ArrowRight, Bug, History, Menu, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ScrollProgressBar } from '@/components/layout/scroll-progress-bar';
import { ThemeToggle } from '@/components/layout/theme-toggle';
import { BriefReadyLogo } from '@/components/ui/brand-logo';
import { cn } from '@/lib/utils/cn';

interface SiteNavbarProps {
  savedRequestCount: number;
  showPreviousRequests: boolean;
  onTogglePreviousRequests: () => void;
  onJumpToAnalyze: () => void;
  onOpenFeedback?: () => void;
}

const NAV_LINKS = [
  { href: '#how-it-works', label: 'How it works' },
  { href: '#features', label: 'Round 3 Stack' },
  { href: '#privacy', label: 'Privacy' },
  { href: '#faq', label: 'FAQ' },
] as const;

export function SiteNavbar({
  savedRequestCount,
  showPreviousRequests,
  onTogglePreviousRequests,
  onJumpToAnalyze,
  onOpenFeedback,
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
          ? 'border-[#E2E5EB] bg-white/95 shadow-xs dark:border-[#1F2937] dark:bg-[#11161F]/95'
          : 'border-transparent bg-[#FAF9F5]/95 dark:bg-[#0A0D12]/95',
      )}
    >
      <div className="mx-auto flex h-18 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <a
          href="#top"
          onClick={() => setActiveAnchor('')}
          className="inline-flex items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0D5C63] dark:focus-visible:outline-[#2DD4BF]"
        >
          <BriefReadyLogo size={32} />
          <span className="text-lg font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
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
                  'relative py-1 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0D5C63] dark:focus-visible:outline-[#2DD4BF]',
                  isActive
                    ? 'text-[#0F172A] dark:text-[#F8FAFC]'
                    : 'text-[#475569] hover:text-[#0F172A] dark:text-[#CBD5E1] dark:hover:text-[#F8FAFC]',
                )}
              >
                {item.label}
                <span
                  aria-hidden="true"
                  className={cn(
                    'absolute inset-x-0 -bottom-0.5 h-0.5 rounded-full bg-[#0D5C63] transition-transform duration-200 dark:bg-[#2DD4BF]',
                    isActive ? 'scale-x-100' : 'scale-x-0',
                  )}
                />
              </a>
            );
          })}
        </nav>

        <div className="hidden items-center gap-2.5 lg:flex">
          {onOpenFeedback && (
            <button
              type="button"
              onClick={onOpenFeedback}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E5EB] bg-white px-2.5 py-2 text-xs font-semibold text-[#475569] transition-colors hover:border-[#0D5C63]/50 hover:text-[#0F172A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:border-[#1F2937] dark:bg-[#11161F] dark:text-[#CBD5E1] dark:hover:text-[#F8FAFC]"
            >
              <Bug className="h-3.5 w-3.5 text-[#0D5C63] dark:text-[#2DD4BF]" aria-hidden="true" />
              Report Issue
            </button>
          )}

          <button
            type="button"
            onClick={onTogglePreviousRequests}
            aria-expanded={showPreviousRequests}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E5EB] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#0D5C63]/50 hover:bg-[#FAF9F5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:border-[#1F2937] dark:bg-[#11161F] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/50 dark:hover:bg-[#161C28]"
          >
            <History
              className="h-3.5 w-3.5 text-[#0D5C63] dark:text-[#2DD4BF]"
              aria-hidden="true"
            />
            Previous requests ({savedRequestCount})
          </button>

          <ThemeToggle />

          <button
            type="button"
            onClick={onJumpToAnalyze}
            className="group inline-flex items-center gap-2 rounded-full bg-[#0F172A] px-4 py-2 text-sm font-semibold text-white shadow-xs transition-all duration-200 hover:bg-[#1E293B] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:bg-[#0D5C63] dark:hover:bg-[#0F766E] dark:focus-visible:outline-[#2DD4BF]"
          >
            Analyze a Request
            <ArrowRight
              className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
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
            className="inline-flex items-center justify-center rounded-lg border border-[#E2E5EB] bg-white p-2 text-[#0F172A] hover:bg-[#FAF9F5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:border-[#1F2937] dark:bg-[#11161F] dark:text-[#F8FAFC]"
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
        <div className="border-t border-[#E2E5EB] bg-white px-4 py-4 shadow-sm lg:hidden dark:border-[#1F2937] dark:bg-[#11161F]">
          <nav aria-label="Mobile navigation" className="flex flex-col space-y-1.5">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => handleAnchorClick(item.href)}
                className="rounded-lg px-3 py-2 text-sm font-medium text-[#0F172A] hover:bg-[#FAF9F5] dark:text-[#F8FAFC] dark:hover:bg-[#161C28]"
              >
                {item.label}
              </a>
            ))}
          </nav>
          <div className="mt-4 flex flex-col gap-2 border-t border-[#E2E5EB] pt-3 dark:border-[#1F2937]">
            {onOpenFeedback && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenFeedback();
                }}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#E2E5EB] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#1F2937] dark:bg-[#161C28] dark:text-[#F8FAFC]"
              >
                <Bug
                  className="h-3.5 w-3.5 text-[#0D5C63] dark:text-[#2DD4BF]"
                  aria-hidden="true"
                />
                Report Issue
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onTogglePreviousRequests();
                setMobileMenuOpen(false);
              }}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#E2E5EB] bg-[#FAF9F5] px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#1F2937] dark:bg-[#161C28] dark:text-[#F8FAFC]"
            >
              <History
                className="h-3.5 w-3.5 text-[#0D5C63] dark:text-[#2DD4BF]"
                aria-hidden="true"
              />
              Previous requests ({savedRequestCount})
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onJumpToAnalyze();
              }}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F172A] px-4 py-2.5 text-sm font-semibold text-white dark:bg-[#0D5C63]"
            >
              Analyze a Request
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
      <ScrollProgressBar />
    </header>
  );
}
