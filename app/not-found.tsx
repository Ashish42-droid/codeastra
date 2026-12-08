import Link from 'next/link';

export default function NotFoundPage() {
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-xl flex-col items-start justify-center px-6 py-16">
      <p className="text-xs font-bold tracking-wide text-[#1b2559] uppercase dark:text-indigo-300">
        404 — Page Not Found
      </p>
      <h1 className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-100">
        This page does not exist in BriefReady.
      </h1>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
        Return to the single-screen workspace to analyse a client request and export your brief.
      </p>
      <Link
        href="/"
        className="mt-5 inline-flex items-center rounded-lg bg-[#1b2559] px-4 py-2 text-sm font-semibold text-white hover:bg-[#25337a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1b2559] dark:bg-indigo-700 dark:hover:bg-indigo-600"
      >
        Back to BriefReady
      </Link>
    </main>
  );
}
