'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { Activity, BookOpen, CalendarClock, Menu, Moon, Sun, X } from 'lucide-react';
import { useTheme } from '@/components/ThemeProvider';
import {
  computeProgressSummary,
  getProgressSnapshot,
  getServerProgressSnapshot,
  subscribeProgressStore,
} from '@/lib/local-progress';
import { cn } from '@/lib/utils';

export function Navbar() {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);

  const progressStore = useSyncExternalStore(
    subscribeProgressStore,
    getProgressSnapshot,
    getServerProgressSnapshot
  );

  const { dueCount, solvedCount } = useMemo(
    () => computeProgressSummary(progressStore),
    [progressStore]
  );

  const navItems = [
    { href: '/', label: 'Problems Catalog', icon: BookOpen },
    { href: '/progress', label: 'Generation Progress', icon: Activity },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--bg-elevated)]/90 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2.5 font-semibold tracking-tight">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-xs font-bold text-white shadow-sm">
              DSA
            </span>
            <span className="text-base sm:text-lg">DSA Atlas</span>
          </Link>

          <nav className="hidden items-center gap-1 md:flex" aria-label="Primary">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === '/'
                  ? pathname === '/' || pathname.startsWith('/problems')
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    'flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                    active
                      ? 'bg-indigo-600/10 text-indigo-500 dark:bg-indigo-500/15 dark:text-indigo-400'
                      : 'text-[var(--fg-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--fg)]'
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/?revision=due"
            title="Problems due for revision in this browser"
            className={cn(
              'hidden items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors sm:flex',
              dueCount > 0
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-300'
                : 'border-[var(--border)] bg-[var(--bg-muted)] text-[var(--fg-muted)]'
            )}
          >
            <CalendarClock className="h-3.5 w-3.5" />
            <span>{dueCount} due</span>
            <span className="opacity-50">•</span>
            <span>{solvedCount} solved</span>
          </Link>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--bg-muted)] text-[var(--fg)] transition-colors hover:border-indigo-500/50"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--bg-muted)] md:hidden"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {mobileOpen ? (
        <div className="border-t border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-3 md:hidden">
          <div className="flex flex-col gap-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-[var(--fg)] hover:bg-[var(--bg-muted)]"
                >
                  <Icon className="h-4 w-4 text-indigo-500" />
                  {item.label}
                </Link>
              );
            })}
            <Link
              href="/?revision=due"
              onClick={() => setMobileOpen(false)}
              className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--bg-muted)] px-3 py-2 text-xs font-medium"
            >
              <span className="flex items-center gap-1.5">
                <CalendarClock className="h-3.5 w-3.5 text-amber-500" />
                Browser Revision Queue
              </span>
              <span>
                {dueCount} due • {solvedCount} solved
              </span>
            </Link>
          </div>
        </div>
      ) : null}
    </header>
  );
}
