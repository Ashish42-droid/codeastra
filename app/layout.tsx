import '@/frontend/styles/globals.css';
import type { Metadata } from 'next';
import { Inter } from 'next/font/google';

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
});

export const metadata: Metadata = {
  title: 'BriefReady — Turn Client Requests Into Clear Project Briefs',
  description:
    'Stop guessing what clients mean. Extract confirmed requirements with verbatim quotes, surface vague wording and missing decisions, and generate prioritized client questions.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="min-h-screen overflow-x-hidden bg-[#F7F9FC] text-[#17243A] antialiased dark:bg-[#090E1A] dark:text-slate-100">
        {children}
      </body>
    </html>
  );
}
