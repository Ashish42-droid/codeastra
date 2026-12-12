import Link from 'next/link';

export default function NotFoundPage() {
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-xl flex-col items-start justify-center px-6 py-16">
      <p className="text-xs font-bold tracking-wide text-[#0D5C63] uppercase dark:text-[#2DD4BF]">
        404 — Page Not Found
      </p>
      <h1 className="mt-2 text-2xl font-bold text-[#0F172A] dark:text-[#F8FAFC]">
        This page does not exist in BriefReady.
      </h1>
      <p className="mt-2 text-sm text-[#475569] dark:text-[#CBD5E1]">
        Return to the workspace to analyze a request or export a verified brief.
      </p>
      <Link
        href="/"
        className="mt-5 inline-flex items-center rounded-full bg-[#0F172A] px-5 py-2.5 text-sm font-semibold text-white transition-transform hover:bg-[#1E293B] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63] dark:bg-[#0D5C63] dark:hover:bg-[#0F766E] dark:focus-visible:outline-[#2DD4BF]"
      >
        Back to BriefReady
      </Link>
    </main>
  );
}
