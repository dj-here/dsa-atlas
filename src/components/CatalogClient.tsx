'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  Filter,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Upload,
} from 'lucide-react';
import type { CatalogResult, ProblemListItem } from '@/lib/catalog-queries';
import {
  computeProgressSummary,
  getProgressSnapshot,
  getServerProgressSnapshot,
  getTodayIsoDate,
  isRevisionDue,
  parseImportedProgressJson,
  subscribeProgressStore,
  writeProgressStore,
  type StudyStatus,
} from '@/lib/local-progress';
import { cn, formatNumber, statusBadgeLabel } from '@/lib/utils';

interface CatalogClientProps {
  initialData: CatalogResult;
  initialFilters: {
    q: string;
    difficulty: string;
    topic: string;
    pattern: string;
    status: string;
    revision: string;
    page: number;
    limit: number;
  };
}

function difficultyColor(diff: string) {
  if (diff === 'Easy') {
    return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400';
  }
  if (diff === 'Medium') {
    return 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400';
  }
  return 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400';
}

function statusPillClasses(status: string) {
  if (status === 'tested') {
    return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400';
  }
  if (status === 'needs-review') {
    return 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300';
  }
  if (status === 'generating') {
    return 'border-indigo-500/30 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400';
  }
  if (status === 'failed') {
    return 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400';
  }
  return 'border-[var(--border)] bg-[var(--bg-muted)] text-[var(--fg-muted)]';
}

function studyPillClasses(studyStatus: StudyStatus) {
  if (studyStatus === 'solved') {
    return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300';
  }
  if (studyStatus === 'revisit') {
    return 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-300';
  }
  if (studyStatus === 'attempted') {
    return 'border-sky-500/30 bg-sky-500/10 text-sky-600 dark:text-sky-300';
  }
  return 'border-[var(--border)] bg-[var(--bg-muted)] text-[var(--fg-muted)]';
}

export function CatalogClient({ initialData, initialFilters }: CatalogClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const data = initialData;
  const [q, setQ] = useState(initialFilters.q);
  const [difficulty, setDifficulty] = useState(initialFilters.difficulty);
  const [topic, setTopic] = useState(initialFilters.topic);
  const [pattern, setPattern] = useState(initialFilters.pattern);
  const [status, setStatus] = useState(initialFilters.status);
  const [revisionFilter, setRevisionFilter] = useState(initialFilters.revision);
  const [limit, setLimit] = useState(initialFilters.limit);
  const [showFiltersMobile, setShowFiltersMobile] = useState(false);

  const progressStore = useSyncExternalStore(
    subscribeProgressStore,
    getProgressSnapshot,
    getServerProgressSnapshot
  );
  const [browserFilterData, setBrowserFilterData] = useState<CatalogResult | null>(null);
  const [browserFilterLoading, setBrowserFilterLoading] = useState(false);
  const [importNotice, setImportNotice] = useState<string | null>(null);

  const todayStr = useMemo(() => getTodayIsoDate(), []);
  const summary = useMemo(
    () => computeProgressSummary(progressStore, todayStr),
    [progressStore, todayStr]
  );

  const activeRevision = searchParams.get('revision') ?? revisionFilter;

  const matchingBrowserNumbers = useMemo(() => {
    if (!activeRevision) return null;
    return Object.values(progressStore.entries)
      .filter((entry) => {
        if (activeRevision === 'due') return isRevisionDue(entry, todayStr);
        return entry.studyStatus === activeRevision;
      })
      .map((e) => e.number);
  }, [activeRevision, progressStore, todayStr]);

  // When a browser-only filter (`revision=due|solved|attempted|revisit`) is active,
  // query /api/problems with the matching local problem numbers.
  useEffect(() => {
    if (!activeRevision || !matchingBrowserNumbers || matchingBrowserNumbers.length === 0) {
      return;
    }

    let cancelled = false;
    const controller = new AbortController();

    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (difficulty) params.set('difficulty', difficulty);
    if (topic) params.set('topic', topic);
    if (pattern) params.set('pattern', pattern);
    if (status) params.set('status', status);
    params.set('numbers', matchingBrowserNumbers.slice(0, 500).join(','));
    params.set('page', searchParams.get('page') ?? '1');
    params.set('limit', String(limit));

    Promise.resolve().then(() => {
      if (!cancelled) setBrowserFilterLoading(true);
    });

    fetch(`/api/problems?${params.toString()}`, { signal: controller.signal })
      .then((res) => res.json())
      .then((json: CatalogResult) => {
        if (!cancelled && json && Array.isArray(json.items)) {
          setBrowserFilterData(json);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setBrowserFilterLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [activeRevision, matchingBrowserNumbers, searchParams, q, difficulty, topic, pattern, status, limit]);

  const effectiveData: CatalogResult = useMemo(() => {
    if (!activeRevision) return data;
    if (!matchingBrowserNumbers || matchingBrowserNumbers.length === 0) {
      return {
        ...data,
        items: [],
        totalFiltered: 0,
        page: 1,
        totalPages: 1,
      };
    }
    return browserFilterData ?? data;
  }, [activeRevision, matchingBrowserNumbers, browserFilterData, data]);

  const navigateWithParams = useCallback(
    (overrides: Record<string, string | number | undefined>) => {
      const next = new URLSearchParams();
      const merged: Record<string, string | number | undefined> = {
        q,
        difficulty,
        topic,
        pattern,
        status,
        revision: revisionFilter,
        limit: limit !== 25 ? limit : undefined,
        page: 1,
        ...overrides,
      };

      for (const [k, v] of Object.entries(merged)) {
        if (v !== undefined && v !== '' && !(k === 'page' && Number(v) === 1)) {
          next.set(k, String(v));
        }
      }

      const qs = next.toString();
      router.push(qs ? `/?${qs}` : '/');
    },
    [q, difficulty, topic, pattern, status, revisionFilter, limit, router]
  );

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    navigateWithParams({ q: q.trim(), page: 1 });
  };

  const handleResetFilters = () => {
    setQ('');
    setDifficulty('');
    setTopic('');
    setPattern('');
    setStatus('');
    setRevisionFilter('');
    setLimit(25);
    router.push('/');
  };

  const handleExportProgress = () => {
    const json = JSON.stringify(progressStore, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dsa-atlas-progress-${todayStr}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseImportedProgressJson(String(reader.result ?? ''));
      if (parsed) {
        writeProgressStore(parsed);
        setImportNotice(`Imported ${Object.keys(parsed.entries).length} problem records.`);
      } else {
        setImportNotice('Invalid progress backup JSON file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const testedCount = data.facets.statusCounts['tested'] ?? 0;
  const needsReviewCount = data.facets.statusCounts['needs-review'] ?? 0;
  const pendingCount =
    (data.facets.statusCounts['pending'] ?? 0) +
    (data.facets.statusCounts['generating'] ?? 0) +
    (data.facets.statusCounts['failed'] ?? 0);

  const pageNumbers = useMemo(() => {
    const current = effectiveData.page;
    const total = effectiveData.totalPages;
    const pages: number[] = [];
    const start = Math.max(1, current - 2);
    const end = Math.min(total, current + 2);
    for (let i = start; i <= end; i += 1) pages.push(i);
    return pages;
  }, [effectiveData.page, effectiveData.totalPages]);

  return (
    <div className="space-y-6">
      {/* Top Overview */}
      <section className="surface-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-500 dark:text-indigo-300">
              Original 13-Section Python Study Guides • Zero Copied Statements
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
              Complete Algorithmic Catalog
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-[var(--fg-muted)]">
              Every problem includes original problem framing, edge cases, data structures,
              pseudocode, hidden Python 3 code, dry-run trace, complexity, isolated test checks,
              and retention flashcards.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <button
              type="button"
              onClick={() => {
                setStatus('');
                navigateWithParams({ status: '', page: 1 });
              }}
              className={cn(
                'surface-muted rounded-xl px-3.5 py-2.5 text-left transition-colors hover:border-indigo-500/50',
                status === '' && 'border-indigo-500/60 ring-1 ring-indigo-500/40'
              )}
            >
              <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--fg-muted)]">
                Catalog
              </div>
              <div className="mt-0.5 text-lg font-bold tabular-nums">
                {formatNumber(data.catalogTotalCount)}
              </div>
            </button>
            <button
              type="button"
              onClick={() => {
                const nextStatus = status === 'tested' ? '' : 'tested';
                setStatus(nextStatus);
                navigateWithParams({ status: nextStatus, page: 1 });
              }}
              className={cn(
                'surface-muted rounded-xl px-3.5 py-2.5 text-left transition-colors hover:border-emerald-500/50',
                status === 'tested' && 'border-emerald-500/60 ring-1 ring-emerald-500/40'
              )}
            >
              <div className="text-[11px] font-medium uppercase tracking-wider text-emerald-500">
                Tested
              </div>
              <div className="mt-0.5 text-lg font-bold tabular-nums text-emerald-500">
                {formatNumber(testedCount)}
              </div>
            </button>
            <button
              type="button"
              onClick={() => {
                const nextStatus = status === 'needs-review' ? '' : 'needs-review';
                setStatus(nextStatus);
                navigateWithParams({ status: nextStatus, page: 1 });
              }}
              className={cn(
                'surface-muted rounded-xl px-3.5 py-2.5 text-left transition-colors hover:border-amber-500/50',
                status === 'needs-review' && 'border-amber-500/60 ring-1 ring-amber-500/40'
              )}
            >
              <div className="text-[11px] font-medium uppercase tracking-wider text-amber-500">
                Needs Review
              </div>
              <div className="mt-0.5 text-lg font-bold tabular-nums text-amber-500">
                {formatNumber(needsReviewCount)}
              </div>
            </button>
            <button
              type="button"
              onClick={() => {
                const nextStatus = status === 'pending' ? '' : 'pending';
                setStatus(nextStatus);
                navigateWithParams({ status: nextStatus, page: 1 });
              }}
              className={cn(
                'surface-muted rounded-xl px-3.5 py-2.5 text-left transition-colors hover:border-indigo-500/50',
                status === 'pending' && 'border-indigo-500/60 ring-1 ring-indigo-500/40'
              )}
            >
              <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--fg-muted)]">
                Queued
              </div>
              <div className="mt-0.5 text-lg font-bold tabular-nums">
                {formatNumber(pendingCount)}
              </div>
            </button>
          </div>
        </div>

        {/* Browser progress & revision reminders bar */}
        <div className="mt-5 flex flex-col justify-between gap-3 border-t border-[var(--border)] pt-4 sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-[var(--fg)]">Your Browser Progress:</span>
            <button
              type="button"
              onClick={() =>
                navigateWithParams({ revision: revisionFilter === 'due' ? '' : 'due', page: 1 })
              }
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-medium transition-colors',
                revisionFilter === 'due'
                  ? 'border-amber-500 bg-amber-500 text-slate-950'
                  : summary.dueCount > 0
                    ? 'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-300'
                    : 'border-[var(--border)] bg-[var(--bg-muted)] text-[var(--fg-muted)]'
              )}
            >
              <CalendarClock className="h-3.5 w-3.5" />
              {summary.dueCount} Due for Revision
            </button>
            <button
              type="button"
              onClick={() =>
                navigateWithParams({
                  revision: revisionFilter === 'solved' ? '' : 'solved',
                  page: 1,
                })
              }
              className={cn(
                'rounded-lg border px-2.5 py-1 font-medium transition-colors',
                revisionFilter === 'solved'
                  ? 'border-emerald-500 bg-emerald-500 text-slate-950'
                  : 'border-[var(--border)] bg-[var(--bg-muted)] text-[var(--fg-muted)] hover:text-[var(--fg)]'
              )}
            >
              {summary.solvedCount} Solved
            </button>
            <button
              type="button"
              onClick={() =>
                navigateWithParams({
                  revision: revisionFilter === 'attempted' ? '' : 'attempted',
                  page: 1,
                })
              }
              className={cn(
                'rounded-lg border px-2.5 py-1 font-medium transition-colors',
                revisionFilter === 'attempted'
                  ? 'border-sky-500 bg-sky-500 text-slate-950'
                  : 'border-[var(--border)] bg-[var(--bg-muted)] text-[var(--fg-muted)] hover:text-[var(--fg)]'
              )}
            >
              {summary.attemptedCount} Attempted
            </button>
            <button
              type="button"
              onClick={() =>
                navigateWithParams({
                  revision: revisionFilter === 'revisit' ? '' : 'revisit',
                  page: 1,
                })
              }
              className={cn(
                'rounded-lg border px-2.5 py-1 font-medium transition-colors',
                revisionFilter === 'revisit'
                  ? 'border-amber-500 bg-amber-500 text-slate-950'
                  : 'border-[var(--border)] bg-[var(--bg-muted)] text-[var(--fg-muted)] hover:text-[var(--fg)]'
              )}
            >
              {summary.revisitCount} Revisit
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={handleExportProgress}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-muted)] px-2.5 py-1 font-medium text-[var(--fg-muted)] hover:text-[var(--fg)]"
            >
              <Download className="h-3.5 w-3.5" />
              Export Progress
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-muted)] px-2.5 py-1 font-medium text-[var(--fg-muted)] hover:text-[var(--fg)]"
            >
              <Upload className="h-3.5 w-3.5" />
              Import
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              onChange={handleImportFile}
              className="hidden"
            />
            {importNotice ? (
              <span className="text-indigo-500 dark:text-indigo-300">{importNotice}</span>
            ) : null}
          </div>
        </div>
      </section>

      {!data.dbReady ? (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-5 text-sm text-amber-700 dark:text-amber-300">
          Database catalog is initializing. Check{' '}
          <Link href="/progress" className="font-semibold underline">
            Generation Progress
          </Link>{' '}
          once migrations and catalog sync complete.
        </div>
      ) : null}

      {data.dbReady && pendingCount > 0 ? (
        <div className="surface-card flex flex-col justify-between gap-3 rounded-2xl border-indigo-500/30 bg-indigo-500/5 px-4 py-3 text-xs sm:flex-row sm:items-center sm:text-sm">
          <div className="text-[var(--fg)]">
            <strong>{formatNumber(testedCount)}</strong> problems currently have verified 13-section
            study guides ready; <strong>{formatNumber(pendingCount)}</strong> more are queued in
            free-tier background batches.
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                const nextStatus = status === 'tested' ? '' : 'tested';
                setStatus(nextStatus);
                navigateWithParams({ status: nextStatus, page: 1 });
              }}
              className={cn(
                'rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors',
                status === 'tested'
                  ? 'border-emerald-500 bg-emerald-500 text-slate-950'
                  : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-600 hover:bg-emerald-500/25 dark:text-emerald-300'
              )}
            >
              {status === 'tested' ? 'Showing Ready Only' : 'Show Ready Problems Only'}
            </button>
            <Link
              href="/progress"
              className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-semibold hover:border-indigo-500/50"
            >
              Pipeline Progress
            </Link>
          </div>
        </div>
      ) : null}

      {/* Search and Filters */}
      <section className="surface-card rounded-2xl p-4 sm:p-5">
        <form onSubmit={handleSearchSubmit} className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--fg-muted)]" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by number (e.g. 146), title, slug, topic, or pattern..."
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] py-2.5 pr-3 pl-9 text-sm text-[var(--fg)] placeholder:text-[var(--fg-muted)] focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-indigo-500"
            >
              Search
            </button>
            <button
              type="button"
              onClick={() => setShowFiltersMobile((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg-muted)] px-3 py-2.5 text-sm font-medium md:hidden"
            >
              <SlidersHorizontal className="h-4 w-4" />
              Filters
            </button>
            <button
              type="button"
              onClick={handleResetFilters}
              title="Reset all filters"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg-muted)] px-3 py-2.5 text-sm font-medium text-[var(--fg-muted)] hover:text-[var(--fg)]"
            >
              <RotateCcw className="h-4 w-4" />
              <span className="hidden sm:inline">Reset</span>
            </button>
          </div>
        </form>

        <div
          className={cn(
            'mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5',
            showFiltersMobile ? 'grid' : 'hidden md:grid'
          )}
        >
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--fg-muted)]">
              Difficulty
            </label>
            <select
              value={difficulty}
              onChange={(e) => {
                setDifficulty(e.target.value);
                navigateWithParams({ difficulty: e.target.value, page: 1 });
              }}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            >
              <option value="">All Difficulties</option>
              <option value="Easy">
                Easy ({formatNumber(data.facets.difficultyCounts['Easy'] ?? 0)})
              </option>
              <option value="Medium">
                Medium ({formatNumber(data.facets.difficultyCounts['Medium'] ?? 0)})
              </option>
              <option value="Hard">
                Hard ({formatNumber(data.facets.difficultyCounts['Hard'] ?? 0)})
              </option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--fg-muted)]">Topic</label>
            <select
              value={topic}
              onChange={(e) => {
                setTopic(e.target.value);
                navigateWithParams({ topic: e.target.value, page: 1 });
              }}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            >
              <option value="">All Topics</option>
              {data.facets.topics.map((t) => (
                <option key={t.name} value={t.name}>
                  {t.name} ({t.count})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--fg-muted)]">Pattern</label>
            <select
              value={pattern}
              onChange={(e) => {
                setPattern(e.target.value);
                navigateWithParams({ pattern: e.target.value, page: 1 });
              }}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            >
              <option value="">All Patterns</option>
              {data.facets.patterns.map((p) => (
                <option key={p.name} value={p.name}>
                  {p.name} ({p.count})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--fg-muted)]">
              Verification Status
            </label>
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                navigateWithParams({ status: e.target.value, page: 1 });
              }}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            >
              <option value="">All Statuses</option>
              <option value="tested">Tested ({formatNumber(testedCount)})</option>
              <option value="needs-review">
                Needs Review ({formatNumber(needsReviewCount)})
              </option>
              <option value="pending">
                Queued ({formatNumber(data.facets.statusCounts['pending'] ?? 0)})
              </option>
              <option value="failed">
                Retry Queued ({formatNumber(data.facets.statusCounts['failed'] ?? 0)})
              </option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--fg-muted)]">
              Per Page
            </label>
            <select
              value={limit}
              onChange={(e) => {
                const nextLimit = Number(e.target.value);
                setLimit(nextLimit);
                navigateWithParams({ limit: nextLimit, page: 1 });
              }}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            >
              <option value={25}>25 per page</option>
              <option value={50}>50 per page</option>
              <option value={100}>100 per page</option>
            </select>
          </div>
        </div>
      </section>

      {/* Results Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[var(--fg-muted)]">
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4" />
          <span>
            Showing{' '}
            <strong className="text-[var(--fg)]">{formatNumber(effectiveData.items.length)}</strong>{' '}
            of{' '}
            <strong className="text-[var(--fg)]">
              {formatNumber(effectiveData.totalFiltered)}
            </strong>{' '}
            matching problems
          </span>
          {browserFilterLoading ? (
            <span className="text-xs text-indigo-400">Syncing browser list...</span>
          ) : null}
        </div>
        <div>
          Page <strong className="text-[var(--fg)]">{effectiveData.page}</strong> of{' '}
          <strong className="text-[var(--fg)]">{effectiveData.totalPages}</strong>
        </div>
      </div>

      {/* Problem List (Desktop Table + Mobile Cards) */}
      <section className="surface-card overflow-hidden rounded-2xl">
        {effectiveData.items.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-base font-medium">No matching problems found.</p>
            <p className="mt-1 text-sm text-[var(--fg-muted)]">
              Try clearing search or filter selections.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--bg-muted)]/60 text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                    <th className="px-4 py-3">#</th>
                    <th className="px-4 py-3">Problem</th>
                    <th className="px-4 py-3">Difficulty</th>
                    <th className="px-4 py-3">Topics & Pattern</th>
                    <th className="px-4 py-3">Pipeline Status</th>
                    <th className="px-4 py-3">Your Progress</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {effectiveData.items.map((item: ProblemListItem) => {
                    const localEntry = progressStore.entries[item.slug];
                    const due = isRevisionDue(localEntry, todayStr);
                    return (
                      <tr
                        key={item.id}
                        className="transition-colors hover:bg-[var(--bg-muted)]/40"
                      >
                        <td className="px-4 py-3.5 font-mono text-xs text-[var(--fg-muted)]">
                          {item.number}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-2">
                            <Link
                              href={`/problems/${item.slug}`}
                              className="font-semibold text-[var(--fg)] hover:text-indigo-500 dark:hover:text-indigo-400"
                            >
                              {item.title}
                            </Link>
                            {item.is_premium ? (
                              <span
                                title="Premium problem on LeetCode"
                                className="rounded border border-[var(--border)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--fg-muted)]"
                              >
                                Lock
                              </span>
                            ) : null}
                            <a
                              href={item.original_link}
                              target="_blank"
                              rel="noreferrer"
                              title="Original LeetCode link"
                              className="text-[var(--fg-muted)] hover:text-[var(--fg)]"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={cn(
                              'inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium',
                              difficultyColor(item.difficulty)
                            )}
                          >
                            {item.difficulty}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap gap-1.5">
                            {item.primary_pattern ? (
                              <span className="rounded-md border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-xs font-medium text-indigo-600 dark:text-indigo-300">
                                {item.primary_pattern}
                              </span>
                            ) : null}
                            {item.topics.slice(0, 3).map((t) => (
                              <span
                                key={t}
                                className="rounded-md border border-[var(--border)] bg-[var(--bg-muted)] px-2 py-0.5 text-xs text-[var(--fg-muted)]"
                              >
                                {t}
                              </span>
                            ))}
                            {item.topics.length > 3 ? (
                              <span className="text-xs text-[var(--fg-muted)]">
                                +{item.topics.length - 3}
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            title={item.review_reason ?? undefined}
                            className={cn(
                              'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium',
                              statusPillClasses(item.status)
                            )}
                          >
                            {item.status === 'tested' ? (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            ) : item.status === 'needs-review' ? (
                              <AlertTriangle className="h-3.5 w-3.5" />
                            ) : (
                              <Clock className="h-3.5 w-3.5" />
                            )}
                            {statusBadgeLabel(item.status)}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {localEntry && localEntry.studyStatus !== 'untouched' ? (
                              <span
                                className={cn(
                                  'rounded-full border px-2 py-0.5 text-xs font-medium capitalize',
                                  studyPillClasses(localEntry.studyStatus)
                                )}
                              >
                                {localEntry.studyStatus}
                              </span>
                            ) : (
                              <span className="text-xs text-[var(--fg-muted)]">—</span>
                            )}
                            {due ? (
                              <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-300">
                                Due
                              </span>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="divide-y divide-[var(--border)] md:hidden">
              {effectiveData.items.map((item) => {
                const localEntry = progressStore.entries[item.slug];
                const due = isRevisionDue(localEntry, todayStr);
                return (
                  <div key={item.id} className="space-y-2.5 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        href={`/problems/${item.slug}`}
                        className="text-sm font-semibold text-[var(--fg)] hover:text-indigo-400"
                      >
                        <span className="mr-1.5 font-mono text-xs text-[var(--fg-muted)]">
                          #{item.number}
                        </span>
                        {item.title}
                      </Link>
                      <span
                        className={cn(
                          'shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium',
                          difficultyColor(item.difficulty)
                        )}
                      >
                        {item.difficulty}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium',
                          statusPillClasses(item.status)
                        )}
                      >
                        {item.status === 'needs-review' ? (
                          <AlertTriangle className="h-3 w-3" />
                        ) : null}
                        {statusBadgeLabel(item.status)}
                      </span>
                      {localEntry && localEntry.studyStatus !== 'untouched' ? (
                        <span
                          className={cn(
                            'rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize',
                            studyPillClasses(localEntry.studyStatus)
                          )}
                        >
                          {localEntry.studyStatus}
                        </span>
                      ) : null}
                      {due ? (
                        <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-500">
                          Revision Due
                        </span>
                      ) : null}
                      {item.primary_pattern ? (
                        <span className="rounded border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-[11px] text-indigo-400">
                          {item.primary_pattern}
                        </span>
                      ) : null}
                      {item.topics.slice(0, 3).map((t) => (
                        <span
                          key={t}
                          className="rounded border border-[var(--border)] bg-[var(--bg-muted)] px-2 py-0.5 text-[11px] text-[var(--fg-muted)]"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* Pagination */}
      {effectiveData.totalPages > 1 ? (
        <nav
          aria-label="Pagination"
          className="flex flex-wrap items-center justify-between gap-3 pt-1"
        >
          <button
            type="button"
            disabled={effectiveData.page <= 1}
            onClick={() => navigateWithParams({ page: effectiveData.page - 1 })}
            className="inline-flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] px-3.5 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" />
            Previous
          </button>

          <div className="flex flex-wrap items-center gap-1.5">
            {pageNumbers[0] > 1 ? (
              <>
                <button
                  type="button"
                  onClick={() => navigateWithParams({ page: 1 })}
                  className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-1.5 text-sm"
                >
                  1
                </button>
                {pageNumbers[0] > 2 ? (
                  <span className="px-1 text-[var(--fg-muted)]">...</span>
                ) : null}
              </>
            ) : null}

            {pageNumbers.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => navigateWithParams({ page: p })}
                className={cn(
                  'rounded-lg border px-3 py-1.5 text-sm font-medium',
                  p === effectiveData.page
                    ? 'border-indigo-500 bg-indigo-600 text-white'
                    : 'border-[var(--border)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-muted)]'
                )}
              >
                {p}
              </button>
            ))}

            {pageNumbers[pageNumbers.length - 1] < effectiveData.totalPages ? (
              <>
                {pageNumbers[pageNumbers.length - 1] < effectiveData.totalPages - 1 ? (
                  <span className="px-1 text-[var(--fg-muted)]">...</span>
                ) : null}
                <button
                  type="button"
                  onClick={() => navigateWithParams({ page: effectiveData.totalPages })}
                  className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-1.5 text-sm"
                >
                  {effectiveData.totalPages}
                </button>
              </>
            ) : null}
          </div>

          <button
            type="button"
            disabled={effectiveData.page >= effectiveData.totalPages}
            onClick={() => navigateWithParams({ page: effectiveData.page + 1 })}
            className="inline-flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] px-3.5 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-40"
          >
            Next
            <ChevronRight className="h-4 w-4" />
          </button>
        </nav>
      ) : null}
    </div>
  );
}
