import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import { Navbar } from '@/components/Navbar';
import { ThemeProvider } from '@/components/ThemeProvider';
import './globals.css';

const geistSans = Geist({
  subsets: ['latin'],
  variable: '--font-geist-sans',
});

const geistMono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-geist-mono',
});

export const metadata: Metadata = {
  title: 'DSA Atlas — Original 13-Section Python DSA Study Platform',
  description:
    'Master every algorithmic problem with original 13-section breakdowns, sandbox-verified Python solutions, browser progress tracking, and spaced-repetition revision reminders.',
};

const themeInitScript = `
  (function() {
    try {
      var saved = localStorage.getItem('dsa_atlas_theme');
      if (saved !== 'light') {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
    } catch (e) {
      document.documentElement.classList.add('dark');
    }
  })();
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} dark`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="flex min-h-screen flex-col antialiased">
        <ThemeProvider>
          <Navbar />
          <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">{children}</main>
          <footer className="border-t border-[var(--border)] bg-[var(--bg-elevated)] py-6 text-xs text-[var(--fg-muted)]">
            <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-3 px-4 sm:flex-row sm:items-center sm:px-6">
              <p>
                DSA Atlas — Original Python solutions, test suites, and 13-section study guides.
              </p>
              <p>
                Catalog index metadata (number, title, slug, difficulty, topics, link) sourced from{' '}
                <a
                  href="https://github.com/kamyu104/LeetCode-Solutions"
                  target="_blank"
                  rel="noreferrer"
                  className="underline hover:text-[var(--fg)]"
                >
                  kamyu104/LeetCode-Solutions
                </a>{' '}
                (MIT License).
              </p>
            </div>
          </footer>
        </ThemeProvider>
      </body>
    </html>
  );
}
