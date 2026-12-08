import Link from 'next/link';

export default function NotFoundPage() {
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-xl flex-col items-start justify-center px-6 py-16">
      <p className="text-xs font-bold tracking-wide text-[#2856BD] uppercase dark:text-indigo-300">
        404 — Page Not Found
      </p>
      <h1 className="mt-2 text-2xl font-bold text-[#101D35] dark:text-slate-100">
        This page does not exist in BriefReady.
      </h1>
      <p className="mt-2 text-sm text-[#526077] dark:text-slate-300">
        Return to the workspace to analyze a client request and export your verified brief.
      </p>
      <Link
        href="/"
        className="mt-5 inline-flex items-center rounded-full bg-[#101D35] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#182B49] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4778E8] dark:bg-indigo-700 dark:hover:bg-indigo-600"
      >
        Back to BriefReady
      </Link>
    </main>
  );
}
