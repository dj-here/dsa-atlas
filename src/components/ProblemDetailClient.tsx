'use client';

import Link from 'next/link';
import { useMemo, useState, useSyncExternalStore } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Lightbulb,
  ShieldAlert,
  Terminal,
} from 'lucide-react';
import type { NeighborProblem, ProblemDetail } from '@/lib/catalog-queries';
import {
  addDaysToIsoDate,
  getProgressSnapshot,
  getServerProgressSnapshot,
  getTodayIsoDate,
  isRevisionDue,
  subscribeProgressStore,
  upsertProgressEntry,
  type ProblemProgressEntry,
  type StudyStatus,
} from '@/lib/local-progress';
import { cn, formatRelativeDate, statusBadgeLabel } from '@/lib/utils';

interface ProblemDetailClientProps {
  problem: ProblemDetail;
  prev: NeighborProblem | null;
  next: NeighborProblem | null;
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-700"
    >
      {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
      {copied ? 'Copied' : label}
    </button>
  );
}

function NeighborNav({
  prev,
  next,
}: {
  prev: NeighborProblem | null;
  next: NeighborProblem | null;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      {prev ? (
        <Link
          href={`/problems/${prev.slug}`}
          className="surface-card inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-medium hover:border-indigo-500/50"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" />
          <span className="truncate max-w-[200px] sm:max-w-xs">
            #{prev.number} {prev.title}
          </span>
        </Link>
      ) : (
        <span />
      )}

      {next ? (
        <Link
          href={`/problems/${next.slug}`}
          className="surface-card inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-medium hover:border-indigo-500/50"
        >
          <span className="truncate max-w-[200px] sm:max-w-xs">
            #{next.number} {next.title}
          </span>
          <ArrowRight className="h-4 w-4 shrink-0" />
        </Link>
      ) : null}
    </div>
  );
}

export function ProblemDetailClient({ problem, prev, next }: ProblemDetailClientProps) {
  const [solutionsVisible, setSolutionsVisible] = useState(false);
  const [openCards, setOpenCards] = useState<Record<number, boolean>>({});
  const [showTestLogs, setShowTestLogs] = useState(false);

  const todayStr = getTodayIsoDate();
  const progressStore = useSyncExternalStore(
    subscribeProgressStore,
    getProgressSnapshot,
    getServerProgressSnapshot
  );

  const entry: ProblemProgressEntry = useMemo(
    () =>
      progressStore.entries[problem.slug] ?? {
        number: problem.number,
        slug: problem.slug,
        title: problem.title,
        studyStatus: 'untouched',
        confidence: 2,
        lastPracticedAt: null,
        nextRevisionAt: null,
        revisionIntervalDays: 3,
        notes: '',
      },
    [progressStore, problem.number, problem.slug, problem.title]
  );

  const updateLocal = (patch: Partial<ProblemProgressEntry>) => {
    const updated: ProblemProgressEntry = {
      ...entry,
      ...patch,
      number: problem.number,
      slug: problem.slug,
      title: problem.title,
    };
    upsertProgressEntry(updated);
  };

  const setStudyStatus = (studyStatus: StudyStatus) => {
    const nowIso = new Date().toISOString();
    const nextPatch: Partial<ProblemProgressEntry> = {
      studyStatus,
      lastPracticedAt: nowIso,
    };
    if (studyStatus === 'revisit' && !entry.nextRevisionAt) {
      nextPatch.nextRevisionAt = addDaysToIsoDate(todayStr, 1);
      nextPatch.revisionIntervalDays = 1;
    } else if (studyStatus === 'solved' && !entry.nextRevisionAt) {
      nextPatch.nextRevisionAt = addDaysToIsoDate(todayStr, 3);
      nextPatch.revisionIntervalDays = 3;
    }
    updateLocal(nextPatch);
  };

  const scheduleRevision = (days: number) => {
    updateLocal({
      nextRevisionAt: addDaysToIsoDate(todayStr, days),
      revisionIntervalDays: days,
      lastPracticedAt: entry.lastPracticedAt ?? new Date().toISOString(),
    });
  };

  const sections = problem.sections_json;
  const dueNow = isRevisionDue(entry, todayStr);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--fg-muted)]">
        <Link href="/" className="inline-flex items-center gap-1.5 hover:text-[var(--fg)]">
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Catalog
        </Link>
        <span>Catalog Source: {problem.catalog_source}</span>
      </div>

      <NeighborNav prev={prev} next={next} />

      {/* Unreviewed / Needs-Review Prominent Warning */}
      {problem.status === 'needs-review' ? (
        <div
          role="alert"
          className="rounded-2xl border-2 border-amber-500/60 bg-amber-500/15 p-5 text-amber-900 dark:text-amber-200"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-amber-500" />
            <div className="space-y-1">
              <div className="text-sm font-bold uppercase tracking-wide">
                Needs Review — Unverified Content
              </div>
              <p className="text-sm">
                This problem&apos;s generated solution or problem recall has{' '}
                <strong>not passed full verification</strong> and may be incomplete or inaccurate.
                Never rely on unreviewed material without checking the official problem statement.
              </p>
              {problem.review_reason ? (
                <p className="text-xs font-medium opacity-90">
                  Reason: {problem.review_reason}
                </p>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {/* Problem Header Card */}
      <section className="surface-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm font-bold text-[var(--fg-muted)]">
                #{problem.number}
              </span>
              <span
                className={cn(
                  'rounded-full border px-2.5 py-0.5 text-xs font-medium',
                  problem.difficulty === 'Easy'
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500'
                    : problem.difficulty === 'Medium'
                      ? 'border-amber-500/30 bg-amber-500/10 text-amber-500'
                      : 'border-rose-500/30 bg-rose-500/10 text-rose-500'
                )}
              >
                {problem.difficulty}
              </span>
              <span
                className={cn(
                  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium',
                  problem.status === 'tested'
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500'
                    : problem.status === 'needs-review'
                      ? 'border-amber-500/40 bg-amber-500/15 text-amber-500'
                      : 'border-[var(--border)] bg-[var(--bg-muted)] text-[var(--fg-muted)]'
                )}
              >
                {problem.status === 'tested' ? (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                ) : problem.status === 'needs-review' ? (
                  <AlertTriangle className="h-3.5 w-3.5" />
                ) : (
                  <Clock className="h-3.5 w-3.5" />
                )}
                {statusBadgeLabel(problem.status)}
              </span>
              {problem.is_premium ? (
                <span className="rounded-full border border-[var(--border)] bg-[var(--bg-muted)] px-2.5 py-0.5 text-xs text-[var(--fg-muted)]">
                  Premium Problem
                </span>
              ) : null}
            </div>

            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{problem.title}</h1>

            <div className="flex flex-wrap items-center gap-2">
              {problem.primary_pattern ? (
                <Link
                  href={`/?pattern=${encodeURIComponent(problem.primary_pattern)}`}
                  className="rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1 text-xs font-medium text-indigo-400 hover:bg-indigo-500/20"
                >
                  Pattern: {problem.primary_pattern}
                </Link>
              ) : null}
              {problem.topics.map((topic) => (
                <Link
                  key={topic}
                  href={`/?topic=${encodeURIComponent(topic)}`}
                  className="rounded-lg border border-[var(--border)] bg-[var(--bg-muted)] px-2.5 py-1 text-xs text-[var(--fg-muted)] hover:text-[var(--fg)]"
                >
                  {topic}
                </Link>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={problem.original_link}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg-muted)] px-4 py-2 text-sm font-medium hover:border-indigo-500/50"
            >
              Original LeetCode Problem
              <ExternalLink className="h-4 w-4" />
            </a>
          </div>
        </div>
      </section>

      {/* Browser-Saved Progress & Revision Reminder Widget */}
      <section className="surface-card rounded-2xl p-5">
        <div className="flex flex-col justify-between gap-4 lg:flex-row">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-indigo-400" />
              <h2 className="text-sm font-semibold">Your Browser Study Progress & Revision Reminder</h2>
              {dueNow ? (
                <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-500">
                  Revision Due Now
                </span>
              ) : null}
            </div>

            <div className="flex flex-wrap gap-2">
              {(['untouched', 'attempted', 'solved', 'revisit'] as StudyStatus[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStudyStatus(st)}
                  className={cn(
                    'rounded-lg border px-3 py-1.5 text-xs font-semibold capitalize transition-colors',
                    entry.studyStatus === st
                      ? 'border-indigo-500 bg-indigo-600 text-white'
                      : 'border-[var(--border)] bg-[var(--bg-muted)] text-[var(--fg-muted)] hover:text-[var(--fg)]'
                  )}
                >
                  {st}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-[var(--fg-muted)]">Remind me in:</span>
              {[1, 3, 7, 14, 30].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => scheduleRevision(d)}
                  className={cn(
                    'rounded-lg border px-2.5 py-1 font-medium',
                    entry.revisionIntervalDays === d && entry.nextRevisionAt
                      ? 'border-indigo-500/50 bg-indigo-500/15 text-indigo-400'
                      : 'border-[var(--border)] bg-[var(--bg-muted)] text-[var(--fg-muted)] hover:text-[var(--fg)]'
                  )}
                >
                  +{d}d
                </button>
              ))}
              <input
                type="date"
                value={entry.nextRevisionAt ?? ''}
                onChange={(e) => updateLocal({ nextRevisionAt: e.target.value || null })}
                aria-label="Revision reminder date"
                className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-xs"
              />
              {entry.nextRevisionAt ? (
                <button
                  type="button"
                  onClick={() => updateLocal({ nextRevisionAt: null })}
                  className="text-xs text-[var(--fg-muted)] underline hover:text-[var(--fg)]"
                >
                  Clear
                </button>
              ) : null}
            </div>
          </div>

          <div className="w-full lg:max-w-md space-y-2">
            <div className="flex items-center justify-between text-xs text-[var(--fg-muted)]">
              <span>Personal Notes (saved locally in browser)</span>
              <span>
                {entry.lastPracticedAt
                  ? `Last studied: ${formatRelativeDate(entry.lastPracticedAt)}`
                  : 'Not studied yet'}
              </span>
            </div>
            <textarea
              rows={3}
              value={entry.notes}
              onChange={(e) => updateLocal({ notes: e.target.value })}
              placeholder="Write key invariants, tricky edge cases, or mistakes to remember..."
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] p-2.5 text-xs text-[var(--fg)] placeholder:text-[var(--fg-muted)] focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* Main Content: Pending vs 13 Sections */}
      {!sections ? (
        <section className="surface-card rounded-2xl p-8 text-center space-y-3">
          <Clock className="mx-auto h-8 w-8 text-[var(--fg-muted)]" />
          <h2 className="text-lg font-semibold">
            This problem is currently in the generation queue ({statusBadgeLabel(problem.status)})
          </h2>
          <p className="mx-auto max-w-xl text-sm text-[var(--fg-muted)]">
            Scheduled GitHub Actions runs automatically generate all 13 original study sections,
            validate Python tests inside an isolated no-network sandbox, and publish directly to
            Neon Postgres.
          </p>
          <div className="pt-2">
            <Link
              href="/progress"
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
            >
              View Live Generation Progress
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>
      ) : (
        <div className="space-y-6">
          {/* 1. Problem Understanding */}
          <section className="surface-card rounded-2xl p-6 space-y-4">
            <h2 className="text-lg font-bold">1. Problem Understanding</h2>
            <p className="text-sm leading-relaxed text-[var(--fg)]">
              {sections.problem_understanding.summary}
            </p>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="surface-muted rounded-xl p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                  Core Objective
                </h3>
                <p className="mt-1.5 text-sm">{sections.problem_understanding.core_objective}</p>
              </div>
              <div className="surface-muted rounded-xl p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                  Mental Model
                </h3>
                <p className="mt-1.5 text-sm">{sections.problem_understanding.mental_model}</p>
              </div>
            </div>
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                Key Assumptions
              </h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[var(--fg-muted)]">
                {sections.problem_understanding.key_assumptions.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          </section>

          {/* 2. Input / Output */}
          <section className="surface-card rounded-2xl p-6 space-y-4">
            <h2 className="text-lg font-bold">2. Input &amp; Output Contract</h2>
            <div className="code-surface overflow-x-auto rounded-xl p-3.5 font-mono text-xs sm:text-sm">
              {sections.input_output.function_signature}
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                  Inputs
                </h3>
                {sections.input_output.inputs.map((inp, idx) => (
                  <div key={idx} className="surface-muted rounded-xl p-3 text-sm">
                    <div className="font-mono text-xs font-semibold text-indigo-400">
                      {inp.name}: {inp.type}
                    </div>
                    <p className="mt-1 text-xs text-[var(--fg-muted)]">{inp.description}</p>
                  </div>
                ))}
              </div>
              <div className="space-y-3">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                    Output
                  </h3>
                  <div className="surface-muted mt-2 rounded-xl p-3 text-sm">
                    <div className="font-mono text-xs font-semibold text-emerald-400">
                      {sections.input_output.output.type}
                    </div>
                    <p className="mt-1 text-xs text-[var(--fg-muted)]">
                      {sections.input_output.output.description}
                    </p>
                  </div>
                </div>
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                    Constraints Summary
                  </h3>
                  <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs text-[var(--fg-muted)]">
                    {sections.input_output.constraints_summary.map((c, idx) => (
                      <li key={idx}>{c}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </section>

          {/* 3. Examples */}
          <section className="surface-card rounded-2xl p-6 space-y-4">
            <h2 className="text-lg font-bold">3. Original Examples</h2>
            <div className="grid gap-4 md:grid-cols-2">
              {sections.examples.map((ex, idx) => (
                <div key={idx} className="surface-muted rounded-xl p-4 space-y-2">
                  <div className="text-sm font-semibold">{ex.title}</div>
                  <div className="code-surface overflow-x-auto rounded-lg p-3 font-mono text-xs space-y-1">
                    <div>
                      <span className="text-slate-400">Input: </span>
                      {ex.input_display}
                    </div>
                    <div>
                      <span className="text-slate-400">Output: </span>
                      <span className="text-emerald-400">{ex.output_display}</span>
                    </div>
                  </div>
                  <p className="text-xs leading-relaxed text-[var(--fg-muted)]">{ex.walkthrough}</p>
                </div>
              ))}
            </div>
          </section>

          {/* 4. Edge Cases */}
          <section className="surface-card rounded-2xl p-6 space-y-4">
            <h2 className="text-lg font-bold">4. Edge Cases</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {sections.edge_cases.map((ec, idx) => (
                <div key={idx} className="surface-muted rounded-xl p-4 space-y-1">
                  <div className="text-sm font-semibold text-amber-500">{ec.case_name}</div>
                  <p className="text-xs text-[var(--fg)]">{ec.scenario}</p>
                  <p className="text-xs text-[var(--fg-muted)]">
                    <strong>Handling:</strong> {ec.expected_behavior}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* 5. Data Structure */}
          <section className="surface-card rounded-2xl p-6 space-y-3">
            <h2 className="text-lg font-bold">5. Data Structure Selection</h2>
            <div className="flex flex-wrap gap-2 text-xs">
              <span className="rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1 font-semibold text-indigo-400">
                Primary: {sections.data_structure.primary}
              </span>
              {sections.data_structure.auxiliary.map((aux, idx) => (
                <span
                  key={idx}
                  className="rounded-lg border border-[var(--border)] bg-[var(--bg-muted)] px-2.5 py-1"
                >
                  Auxiliary: {aux}
                </span>
              ))}
            </div>
            <p className="text-sm leading-relaxed">{sections.data_structure.rationale}</p>
            <p className="text-xs text-[var(--fg-muted)]">
              <strong>Alternatives Considered:</strong>{' '}
              {sections.data_structure.alternatives_considered}
            </p>
          </section>

          {/* 6. Approaches */}
          <section className="surface-card rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold">6. Approaches &amp; Pattern</h2>
              <span className="rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-semibold text-indigo-400">
                {sections.approaches.primary_pattern}
              </span>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="surface-muted rounded-xl p-4 space-y-2">
                <div className="text-sm font-semibold">Brute-Force / Baseline</div>
                <p className="text-xs leading-relaxed text-[var(--fg)]">
                  {sections.approaches.brute_force.idea}
                </p>
                <div className="font-mono text-xs text-[var(--fg-muted)]">
                  Time: {sections.approaches.brute_force.time_complexity} • Space:{' '}
                  {sections.approaches.brute_force.space_complexity}
                </div>
                <p className="text-xs text-rose-400">
                  <strong>Limitation:</strong> {sections.approaches.brute_force.limitation}
                </p>
              </div>
              <div className="surface-muted rounded-xl border-emerald-500/30 p-4 space-y-2">
                <div className="text-sm font-semibold text-emerald-500">Optimal Approach</div>
                <p className="text-xs leading-relaxed text-[var(--fg)]">
                  {sections.approaches.optimal.idea}
                </p>
                <p className="text-xs text-[var(--fg-muted)]">
                  <strong>Key Insight:</strong> {sections.approaches.optimal.key_insight}
                </p>
                <p className="text-xs text-[var(--fg-muted)]">
                  <strong>Invariant:</strong> {sections.approaches.optimal.invariant}
                </p>
                <div className="font-mono text-xs text-emerald-400">
                  Time: {sections.approaches.optimal.time_complexity} • Space:{' '}
                  {sections.approaches.optimal.space_complexity}
                </div>
              </div>
            </div>
          </section>

          {/* Hidden Solution Gate (Sections 7-12) */}
          <section className="surface-card rounded-2xl border-indigo-500/30 p-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-base font-bold">
                  {solutionsVisible ? (
                    <Eye className="h-5 w-5 text-indigo-400" />
                  ) : (
                    <EyeOff className="h-5 w-5 text-indigo-400" />
                  )}
                  Solutions &amp; Implementation (Sections 7–12)
                </div>
                <p className="text-xs text-[var(--fg-muted)]">
                  {solutionsVisible
                    ? 'Showing pseudocode, Python 3 solution, dry run, complexity, isolated test output, and optimizations.'
                    : 'Hidden by default so you can design your own approach before inspecting code and walkthroughs.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSolutionsVisible((v) => !v)}
                className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-500"
              >
                {solutionsVisible ? (
                  <>
                    <EyeOff className="h-4 w-4" />
                    Hide Solution &amp; Code
                  </>
                ) : (
                  <>
                    <Eye className="h-4 w-4" />
                    Reveal Solution &amp; Code
                  </>
                )}
              </button>
            </div>
          </section>

          {solutionsVisible ? (
            <div className="space-y-6">
              {/* 7. Logic and Pseudocode */}
              <section className="surface-card rounded-2xl p-6 space-y-4">
                <h2 className="text-lg font-bold">7. Logic &amp; Pseudocode</h2>
                <ol className="list-decimal space-y-1.5 pl-5 text-sm">
                  {sections.logic_and_pseudocode.step_by_step.map((step, idx) => (
                    <li key={idx}>{step}</li>
                  ))}
                </ol>
                <pre className="code-surface overflow-x-auto rounded-xl p-4 font-mono text-xs leading-relaxed">
                  {sections.logic_and_pseudocode.pseudocode}
                </pre>
              </section>

              {/* 8. Code Explanation */}
              <section className="surface-card rounded-2xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-bold">8. Python 3 Code &amp; Explanation</h2>
                  <CopyButton text={sections.code_explanation.code} label="Copy Python Code" />
                </div>
                <pre className="code-surface overflow-x-auto rounded-xl p-4 font-mono text-xs sm:text-sm leading-relaxed">
                  <code>{sections.code_explanation.code}</code>
                </pre>
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                    Line-by-Line Walkthrough
                  </h3>
                  <div className="space-y-2">
                    {sections.code_explanation.line_by_line.map((item, idx) => (
                      <div key={idx} className="surface-muted rounded-xl p-3 text-xs sm:text-sm">
                        <span className="font-mono font-semibold text-indigo-400">
                          {item.lines}:{' '}
                        </span>
                        <span>{item.explanation}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </section>

              {/* 9. Dry Run */}
              <section className="surface-card rounded-2xl p-6 space-y-4">
                <h2 className="text-lg font-bold">9. Step-by-Step Dry Run</h2>
                <p className="text-xs text-[var(--fg-muted)]">
                  <strong>Trace Input:</strong> {sections.dry_run.example_used}
                </p>
                <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
                  <table className="w-full border-collapse text-left text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-[var(--border)] bg-[var(--bg-muted)]">
                        <th className="px-3 py-2 font-semibold">Step</th>
                        <th className="px-3 py-2 font-semibold">State</th>
                        <th className="px-3 py-2 font-semibold">Action / Reasoning</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {sections.dry_run.steps.map((s) => (
                        <tr key={s.step}>
                          <td className="px-3 py-2 font-mono text-xs">{s.step}</td>
                          <td className="px-3 py-2 font-mono text-xs text-indigo-400">{s.state}</td>
                          <td className="px-3 py-2 text-xs sm:text-sm">{s.action}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs sm:text-sm">
                  <strong>Final Result:</strong> {sections.dry_run.final_result}
                </div>
              </section>

              {/* 10. Complexity */}
              <section className="surface-card rounded-2xl p-6 space-y-4">
                <h2 className="text-lg font-bold">10. Complexity Analysis</h2>
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="surface-muted rounded-xl p-4 space-y-1.5">
                    <div className="font-mono text-sm font-bold text-indigo-400">
                      Time: {sections.complexity.time_complexity}
                    </div>
                    <p className="text-xs leading-relaxed text-[var(--fg-muted)]">
                      {sections.complexity.time_derivation}
                    </p>
                  </div>
                  <div className="surface-muted rounded-xl p-4 space-y-1.5">
                    <div className="font-mono text-sm font-bold text-emerald-400">
                      Space: {sections.complexity.space_complexity}
                    </div>
                    <p className="text-xs leading-relaxed text-[var(--fg-muted)]">
                      {sections.complexity.space_derivation}
                    </p>
                  </div>
                </div>
                <p className="text-xs text-[var(--fg-muted)]">
                  <strong>Best / Average / Worst:</strong> {sections.complexity.best_average_worst}
                </p>
              </section>

              {/* 11. Testing */}
              <section className="surface-card rounded-2xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-bold">11. Automated Testing &amp; Sandbox Proof</h2>
                  <CopyButton text={sections.testing.python_test_code} label="Copy Tests" />
                </div>

                {problem.test_summary ? (
                  <div
                    className={cn(
                      'rounded-xl border p-4 text-xs sm:text-sm space-y-2',
                      problem.test_summary.passed
                        ? 'border-emerald-500/30 bg-emerald-500/10'
                        : 'border-amber-500/40 bg-amber-500/10'
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                      <span className="flex items-center gap-2">
                        <Terminal className="h-4 w-4" />
                        Isolated Sandbox Result:{' '}
                        {problem.test_summary.passed ? 'PASSED' : 'FAILED / REVIEW NEEDED'}
                      </span>
                      <span className="font-mono text-xs">
                        {problem.test_summary.passed_count} passed, {problem.test_summary.failed_count}{' '}
                        failed • {problem.test_summary.duration_ms}ms
                      </span>
                    </div>
                    {(problem.test_summary.stdout || problem.test_summary.stderr) ? (
                      <div>
                        <button
                          type="button"
                          onClick={() => setShowTestLogs((s) => !s)}
                          className="text-xs underline"
                        >
                          {showTestLogs ? 'Hide Sandbox Logs' : 'Show Sandbox Logs'}
                        </button>
                        {showTestLogs ? (
                          <pre className="code-surface mt-2 overflow-x-auto rounded-lg p-3 font-mono text-xs">
                            {[problem.test_summary.stdout, problem.test_summary.stderr]
                              .filter(Boolean)
                              .join('\n---\n')}
                          </pre>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                <p className="text-sm">{sections.testing.strategy}</p>
                <ul className="list-disc space-y-1 pl-5 text-xs text-[var(--fg-muted)]">
                  {sections.testing.test_cases_summary.map((t, idx) => (
                    <li key={idx}>{t}</li>
                  ))}
                </ul>
                <pre className="code-surface overflow-x-auto rounded-xl p-4 font-mono text-xs leading-relaxed">
                  <code>{sections.testing.python_test_code}</code>
                </pre>
              </section>

              {/* 12. Optimization */}
              <section className="surface-card rounded-2xl p-6 space-y-4">
                <h2 className="text-lg font-bold">12. Optimization &amp; Follow-up Variants</h2>
                <p className="text-sm">{sections.optimization.bottlenecks_addressed}</p>
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                      Space &amp; Constant-Factor Optimizations
                    </h3>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-xs sm:text-sm text-[var(--fg-muted)]">
                      {sections.optimization.space_or_constant_optimizations.map((o, idx) => (
                        <li key={idx}>{o}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                      Follow-Up Variants
                    </h3>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-xs sm:text-sm text-[var(--fg-muted)]">
                      {sections.optimization.follow_up_variants.map((f, idx) => (
                        <li key={idx}>{f}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </section>
            </div>
          ) : null}

          {/* 13. Retention & Active Recall */}
          <section className="surface-card rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Lightbulb className="h-5 w-5 text-amber-400" />
              <h2 className="text-lg font-bold">13. Retention &amp; Active Recall</h2>
            </div>

            <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 p-4 text-sm font-medium">
              <strong>One-Liner Takeaway:</strong> {sections.retention.one_liner}
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                  Pattern Recognition Triggers
                </h3>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-xs sm:text-sm text-[var(--fg-muted)]">
                  {sections.retention.recognition_triggers.map((t, idx) => (
                    <li key={idx}>{t}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-rose-400">
                  Common Pitfalls to Avoid
                </h3>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-xs sm:text-sm text-[var(--fg-muted)]">
                  {sections.retention.common_mistakes.map((m, idx) => (
                    <li key={idx}>{m}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="space-y-2.5 pt-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                Self-Test Flashcards (click to reveal answer)
              </h3>
              <div className="grid gap-3 md:grid-cols-2">
                {sections.retention.flashcard_qa.map((card, idx) => {
                  const open = !!openCards[idx];
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setOpenCards((prevMap) => ({ ...prevMap, [idx]: !open }))}
                      className="surface-muted rounded-xl p-4 text-left transition-colors hover:border-indigo-500/50"
                    >
                      <div className="text-xs font-semibold text-indigo-400">Q{idx + 1}</div>
                      <div className="mt-1 text-sm font-medium">{card.question}</div>
                      {open ? (
                        <div className="mt-2.5 border-t border-[var(--border)] pt-2 text-xs leading-relaxed text-emerald-500 dark:text-emerald-300">
                          {card.answer}
                        </div>
                      ) : (
                        <div className="mt-2 text-xs text-[var(--fg-muted)]">Tap to reveal answer</div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        </div>
      )}

      <NeighborNav prev={prev} next={next} />
    </div>
  );
}
