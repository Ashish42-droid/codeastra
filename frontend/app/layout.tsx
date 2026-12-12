import '@/styles/globals.css';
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
      <body className="min-h-screen overflow-x-hidden bg-[#FAF9F5] text-[#0F172A] antialiased dark:bg-[#0A0D12] dark:text-[#F8FAFC]">
        {children}
      </body>
    </html>
  );
}
