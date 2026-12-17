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
          className="surface-card inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium hover:border-indigo-500/50 sm:text-sm"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" />
          <span className="max-w-[200px] truncate sm:max-w-xs">
            #{prev.number} {prev.title}
          </span>
        </Link>
      ) : (
        <span />
      )}

      {next ? (
        <Link
          href={`/problems/${next.slug}`}
          className="surface-card inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium hover:border-indigo-500/50 sm:text-sm"
        >
          <span className="max-w-[200px] truncate sm:max-w-xs">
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
  const [showSelfCheckAnswer, setShowSelfCheckAnswer] = useState(false);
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

  const edgeCaseItems = sections
    ? [
        { label: 'Empty Input', text: sections.edge_cases.empty_input },
        { label: 'Single Element', text: sections.edge_cases.single_element },
        { label: 'Duplicate Elements', text: sections.edge_cases.duplicate_elements },
        { label: 'Negative Numbers', text: sections.edge_cases.negative_numbers },
        { label: 'Zero Values', text: sections.edge_cases.zero_values },
        { label: 'Already Sorted Input', text: sections.edge_cases.already_sorted_input },
        { label: 'Reverse-Sorted Input', text: sections.edge_cases.reverse_sorted_input },
        { label: 'Min & Max Constraints', text: sections.edge_cases.min_max_constraints },
        { label: 'No Valid Answer Case', text: sections.edge_cases.no_valid_answer_case },
      ]
    : [];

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
                Verify against the original problem before relying on it.
              </p>
              {problem.review_reason ? (
                <p className="text-xs font-medium opacity-90">Reason: {problem.review_reason}</p>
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
              <h2 className="text-sm font-semibold">
                Your Browser Study Progress &amp; Revision Reminder
              </h2>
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

          <div className="w-full space-y-2 lg:max-w-md">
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
              placeholder="Write your own explanation, observations, and mistakes to remember..."
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] p-2.5 text-xs text-[var(--fg)] placeholder:text-[var(--fg-muted)] focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* Main Content: Pending vs Full 13-Section Study Guide */}
      {!sections ? (
        <section className="surface-card space-y-3 rounded-2xl p-8 text-center">
          <Clock className="mx-auto h-8 w-8 text-[var(--fg-muted)]" />
          <h2 className="text-lg font-semibold">
            This problem is currently in the generation queue ({statusBadgeLabel(problem.status)})
          </h2>
          <p className="mx-auto max-w-xl text-sm text-[var(--fg-muted)]">
            Scheduled GitHub Actions runs automatically generate all 13 original study sections,
            validate Python tests inside an isolated zero-network sandbox, and publish to Neon
            Postgres.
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
          {/* 1. Understanding the Problem Statement */}
          <section className="surface-card space-y-4 rounded-2xl p-6">
            <h2 className="text-lg font-bold">1. Understanding the Problem Statement</h2>
            <p className="text-sm leading-relaxed text-[var(--fg)]">
              {sections.problem_understanding.problem_statement_original}
            </p>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="surface-muted rounded-xl p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                  Given Information
                </h3>
                <p className="mt-1.5 text-sm">
                  {sections.problem_understanding.given_information}
                </p>
              </div>
              <div className="surface-muted rounded-xl p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                  What Needs to Be Found / Returned
                </h3>
                <p className="mt-1.5 text-sm">
                  {sections.problem_understanding.what_to_find_or_return}
                </p>
              </div>
              <div className="surface-muted rounded-xl p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                  Expected Output &amp; Input Parameters
                </h3>
                <p className="mt-1.5 text-sm">{sections.problem_understanding.expected_output}</p>
                <p className="mt-2 text-xs text-[var(--fg-muted)]">
                  {sections.problem_understanding.input_parameters_summary}
                </p>
              </div>
              <div className="surface-muted rounded-xl p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                  Constraints &amp; Scale Implications
                </h3>
                <p className="mt-1.5 text-sm">
                  {sections.problem_understanding.constraints_explained}
                </p>
              </div>
            </div>
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                Special Conditions &amp; Restrictions
              </h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[var(--fg-muted)]">
                {sections.problem_understanding.special_conditions.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          </section>

          {/* 2. Understanding Input and Output */}
          <section className="surface-card space-y-4 rounded-2xl p-6">
            <h2 className="text-lg font-bold">2. Understanding Input and Output</h2>
            <div className="code-surface overflow-x-auto rounded-xl p-3.5 font-mono text-xs sm:text-sm">
              {sections.input_output.function_signature}
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="surface-muted rounded-xl p-4 text-sm">
                <div className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                  Input Format
                </div>
                <p className="mt-1.5">{sections.input_output.input_format}</p>
              </div>
              <div className="surface-muted rounded-xl p-4 text-sm">
                <div className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                  Output Format ({sections.input_output.output_kind})
                </div>
                <p className="mt-1.5">{sections.input_output.output_format}</p>
                <p className="mt-1.5 text-xs text-indigo-400">
                  {sections.input_output.return_vs_print}
                </p>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {sections.input_output.inputs.map((inp, idx) => (
                <div key={idx} className="surface-muted rounded-xl p-3 text-sm">
                  <div className="font-mono text-xs font-semibold text-indigo-400">
                    {inp.name}: {inp.data_type}
                  </div>
                  <p className="mt-1 text-xs text-[var(--fg-muted)]">{inp.description}</p>
                </div>
              ))}
            </div>
          </section>

          {/* 3. Understanding Examples */}
          <section className="surface-card space-y-4 rounded-2xl p-6">
            <h2 className="text-lg font-bold">3. Understanding Examples</h2>
            <div className="grid gap-4 md:grid-cols-2">
              {sections.examples.worked_examples.map((ex, idx) => (
                <div key={idx} className="surface-muted space-y-2 rounded-xl p-4">
                  <div className="text-sm font-semibold">{ex.title}</div>
                  <div className="code-surface space-y-1 overflow-x-auto rounded-lg p-3 font-mono text-xs">
                    <div>
                      <span className="text-slate-400">Input: </span>
                      {ex.input_display}
                    </div>
                    <div>
                      <span className="text-slate-400">Output: </span>
                      <span className="text-emerald-400">{ex.output_display}</span>
                    </div>
                  </div>
                  <p className="text-xs leading-relaxed text-[var(--fg)]">
                    <strong>Manual Verification:</strong> {ex.manual_verification}
                  </p>
                  <p className="text-xs text-indigo-400">
                    <strong>Case Covered:</strong> {ex.special_case_covered}
                  </p>
                </div>
              ))}
            </div>
            <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 p-4 text-xs sm:text-sm space-y-2">
              <div>
                <strong>Test Your Understanding (Create Your Own Example):</strong>{' '}
                {sections.examples.self_check_example_prompt}
              </div>
              <button
                type="button"
                onClick={() => setShowSelfCheckAnswer((v) => !v)}
                className="text-xs font-semibold text-indigo-400 underline"
              >
                {showSelfCheckAnswer ? 'Hide Sample Check' : 'Check Sample Answer'}
              </button>
              {showSelfCheckAnswer ? (
                <p className="text-xs text-emerald-500 dark:text-emerald-300">
                  {sections.examples.self_check_example_answer}
                </p>
              ) : null}
            </div>
          </section>

          {/* 4. Identifying Edge Cases */}
          <section className="surface-card space-y-4 rounded-2xl p-6">
            <h2 className="text-lg font-bold">4. Identifying Edge Cases</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {edgeCaseItems.map((ec) => (
                <div key={ec.label} className="surface-muted space-y-1 rounded-xl p-3.5">
                  <div className="text-xs font-semibold text-amber-500">{ec.label}</div>
                  <p className="text-xs leading-relaxed text-[var(--fg-muted)]">{ec.text}</p>
                </div>
              ))}
            </div>
            {sections.edge_cases.extra_edge_cases.length > 0 ? (
              <ul className="list-disc space-y-1 pl-5 text-xs text-[var(--fg-muted)]">
                {sections.edge_cases.extra_edge_cases.map((extra, idx) => (
                  <li key={idx}>{extra}</li>
                ))}
              </ul>
            ) : null}
          </section>

          {/* 5. Identifying the Data Structure */}
          <section className="surface-card space-y-3 rounded-2xl p-6">
            <h2 className="text-lg font-bold">5. Identifying the Data Structure</h2>
            <div className="flex flex-wrap gap-2 text-xs">
              <span className="rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1 font-semibold text-indigo-400">
                Primary: {sections.data_structure.primary}
              </span>
              {sections.data_structure.required_structures.map((ds, idx) => (
                <span
                  key={idx}
                  className="rounded-lg border border-[var(--border)] bg-[var(--bg-muted)] px-2.5 py-1"
                >
                  {ds}
                </span>
              ))}
              {sections.data_structure.auxiliary.map((aux, idx) => (
                <span
                  key={`aux-${idx}`}
                  className="rounded-lg border border-[var(--border)] bg-[var(--bg-muted)] px-2.5 py-1 text-[var(--fg-muted)]"
                >
                  Auxiliary: {aux}
                </span>
              ))}
            </div>
            <div className="grid gap-3 md:grid-cols-3 text-xs sm:text-sm">
              <div className="surface-muted rounded-xl p-3.5">
                <div className="font-semibold">Why Required?</div>
                <p className="mt-1 text-xs text-[var(--fg-muted)]">
                  {sections.data_structure.why_required}
                </p>
              </div>
              <div className="surface-muted rounded-xl p-3.5">
                <div className="font-semibold">Alternative Structures</div>
                <p className="mt-1 text-xs text-[var(--fg-muted)]">
                  {sections.data_structure.alternative_structures}
                </p>
              </div>
              <div className="surface-muted rounded-xl p-3.5">
                <div className="font-semibold">Advantages</div>
                <p className="mt-1 text-xs text-[var(--fg-muted)]">
                  {sections.data_structure.advantages}
                </p>
              </div>
            </div>
          </section>

          {/* 6. Identifying the Algorithm / Approach */}
          <section className="surface-card space-y-4 rounded-2xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold">6. Identifying the Algorithm / Approach</h2>
              <span className="rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-semibold text-indigo-400">
                {sections.approaches.primary_pattern}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5 text-xs">
              {sections.approaches.possible_approaches.map((ap, idx) => (
                <span
                  key={idx}
                  className="rounded-md border border-[var(--border)] bg-[var(--bg-muted)] px-2.5 py-1 text-[var(--fg-muted)]"
                >
                  {ap}
                </span>
              ))}
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="surface-muted space-y-2 rounded-xl p-4">
                <div className="text-sm font-semibold">Brute-Force Approach</div>
                <p className="text-xs leading-relaxed text-[var(--fg)]">
                  {sections.approaches.brute_force.idea}
                </p>
                <div className="font-mono text-xs text-[var(--fg-muted)]">
                  Time: {sections.approaches.brute_force.time_complexity} • Space:{' '}
                  {sections.approaches.brute_force.space_complexity}
                </div>
                <p className="text-xs text-rose-400">
                  <strong>Why Less Efficient:</strong>{' '}
                  {sections.approaches.brute_force.why_less_efficient}
                </p>
              </div>
              <div className="surface-muted space-y-2 rounded-xl border-emerald-500/30 p-4">
                <div className="text-sm font-semibold text-emerald-500">
                  Optimized Approach ({sections.approaches.optimal.algorithm_name})
                </div>
                <p className="text-xs leading-relaxed text-[var(--fg)]">
                  {sections.approaches.optimal.idea}
                </p>
                <p className="text-xs text-[var(--fg-muted)]">
                  <strong>Why It Works:</strong> {sections.approaches.optimal.why_it_works}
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
                    ? 'Showing logic/pseudocode, Python code walkthrough, dry run table, complexity derivation, isolated test proof, and optimizations.'
                    : 'Hidden by default — attempt your own solution before revealing Sections 7–12.'}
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
              {/* 7. Developing the Logic */}
              <section className="surface-card space-y-4 rounded-2xl p-6">
                <h2 className="text-lg font-bold">7. Developing the Logic</h2>
                <ol className="list-decimal space-y-1.5 pl-5 text-sm">
                  {sections.logic_and_pseudocode.smaller_steps.map((step, idx) => (
                    <li key={idx}>{step}</li>
                  ))}
                </ol>
                <div className="grid gap-4 md:grid-cols-2 text-xs">
                  <div className="surface-muted rounded-xl p-4 space-y-1.5">
                    <div className="font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                      Conditions Required
                    </div>
                    <ul className="list-disc space-y-1 pl-4">
                      {sections.logic_and_pseudocode.conditions_required.map((c, idx) => (
                        <li key={idx}>{c}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="surface-muted rounded-xl p-4 space-y-1.5">
                    <div className="font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                      Loops &amp; Termination
                    </div>
                    <ul className="list-disc space-y-1 pl-4">
                      {sections.logic_and_pseudocode.loops_required.map((l, idx) => (
                        <li key={idx}>{l}</li>
                      ))}
                    </ul>
                    <p className="pt-1 text-[var(--fg-muted)]">
                      <strong>Updates:</strong> {sections.logic_and_pseudocode.variable_updates}
                    </p>
                    <p className="text-[var(--fg-muted)]">
                      <strong>Termination:</strong>{' '}
                      {sections.logic_and_pseudocode.termination_condition}
                    </p>
                  </div>
                </div>
                <pre className="code-surface overflow-x-auto rounded-xl p-4 font-mono text-xs leading-relaxed">
                  {sections.logic_and_pseudocode.pseudocode}
                </pre>
              </section>

              {/* 8. Understanding the Code */}
              <section className="surface-card space-y-4 rounded-2xl p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-bold">8. Understanding the Code (Python 3)</h2>
                  <CopyButton text={sections.code_explanation.code} label="Copy Python Code" />
                </div>
                <pre className="code-surface overflow-x-auto rounded-xl p-4 font-mono text-xs leading-relaxed sm:text-sm">
                  <code>{sections.code_explanation.code}</code>
                </pre>
                <p className="text-xs text-[var(--fg-muted)]">
                  <strong>Signature &amp; Return:</strong>{' '}
                  {sections.code_explanation.parameters_and_return_type}
                </p>
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                      Variables &amp; Purpose
                    </h3>
                    {sections.code_explanation.variables_explained.map((v, idx) => (
                      <div key={idx} className="surface-muted rounded-xl p-3 text-xs">
                        <span className="font-mono font-semibold text-indigo-400">{v.name}: </span>
                        <span>{v.purpose}</span>
                      </div>
                    ))}
                  </div>
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                      Built-in Methods Used
                    </h3>
                    {sections.code_explanation.builtin_methods_used.length === 0 ? (
                      <p className="text-xs text-[var(--fg-muted)]">Pure language primitives only.</p>
                    ) : (
                      sections.code_explanation.builtin_methods_used.map((m, idx) => (
                        <div key={idx} className="surface-muted rounded-xl p-3 text-xs">
                          <span className="font-mono font-semibold text-emerald-400">
                            {m.method}:{' '}
                          </span>
                          <span>{m.purpose}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                    Conditions, Loops, Indexing &amp; Return Explained
                  </h3>
                  <ul className="list-disc space-y-1 pl-5 text-xs sm:text-sm text-[var(--fg-muted)]">
                    {sections.code_explanation.conditions_and_loops_explained.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                    Line-by-Line Walkthrough
                  </h3>
                  {sections.code_explanation.line_by_line.map((item, idx) => (
                    <div key={idx} className="surface-muted rounded-xl p-3 text-xs sm:text-sm">
                      <span className="font-mono font-semibold text-indigo-400">
                        {item.lines}:{' '}
                      </span>
                      <span>{item.explanation}</span>
                    </div>
                  ))}
                </div>
              </section>

              {/* 9. Dry Run / Trace the Code */}
              <section className="surface-card space-y-4 rounded-2xl p-6">
                <h2 className="text-lg font-bold">9. Dry Run / Trace the Code</h2>
                <p className="text-xs text-[var(--fg-muted)]">
                  <strong>Trace Input:</strong> {sections.dry_run.example_used}
                </p>
                <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--border)] bg-[var(--bg-muted)]">
                        <th className="px-3 py-2 font-semibold">Step</th>
                        <th className="px-3 py-2 font-semibold">Iteration</th>
                        <th className="px-3 py-2 font-semibold">Conditions</th>
                        <th className="px-3 py-2 font-semibold">Variables</th>
                        <th className="px-3 py-2 font-semibold">Modifications</th>
                        <th className="px-3 py-2 font-semibold">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {sections.dry_run.steps.map((s) => (
                        <tr key={s.step}>
                          <td className="px-3 py-2 font-mono">{s.step}</td>
                          <td className="px-3 py-2">{s.iteration_or_loop}</td>
                          <td className="px-3 py-2">{s.condition_checks}</td>
                          <td className="px-3 py-2 font-mono text-indigo-400">
                            {s.variable_state}
                          </td>
                          <td className="px-3 py-2 font-mono">{s.container_modifications}</td>
                          <td className="px-3 py-2">{s.action}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="text-xs text-[var(--fg-muted)]">
                  <strong>Output Generation:</strong> {sections.dry_run.how_output_is_generated}
                </p>
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs sm:text-sm">
                  <strong>Final Result:</strong> {sections.dry_run.final_result}
                </div>
              </section>

              {/* 10. Time and Space Complexity */}
              <section className="surface-card space-y-4 rounded-2xl p-6">
                <h2 className="text-lg font-bold">10. Time and Space Complexity</h2>
                <p className="text-xs text-[var(--fg-muted)]">
                  {sections.complexity.time_complexity_meaning}
                </p>
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="surface-muted space-y-1.5 rounded-xl p-4">
                    <div className="font-mono text-sm font-bold text-indigo-400">
                      Time: {sections.complexity.time_complexity}
                    </div>
                    <p className="text-xs text-[var(--fg)]">
                      {sections.complexity.loops_and_recursion_breakdown}
                    </p>
                    <p className="text-xs leading-relaxed text-[var(--fg-muted)]">
                      {sections.complexity.time_derivation}
                    </p>
                  </div>
                  <div className="surface-muted space-y-1.5 rounded-xl p-4">
                    <div className="font-mono text-sm font-bold text-emerald-400">
                      Space: {sections.complexity.space_complexity}
                    </div>
                    <p className="text-xs text-[var(--fg)]">
                      <strong>Auxiliary Structures:</strong>{' '}
                      {sections.complexity.auxiliary_structures_used}
                    </p>
                    <p className="text-xs leading-relaxed text-[var(--fg-muted)]">
                      {sections.complexity.space_derivation}
                    </p>
                  </div>
                </div>
                <div className="space-y-1 text-xs text-[var(--fg-muted)]">
                  <p>
                    <strong>Why Optimized Is Better:</strong>{' '}
                    {sections.complexity.why_optimized_is_better}
                  </p>
                  <p>
                    <strong>Best / Average / Worst:</strong> {sections.complexity.best_average_worst}
                  </p>
                </div>
              </section>

              {/* 11. Testing the Solution */}
              <section className="surface-card space-y-4 rounded-2xl p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-bold">11. Testing the Solution</h2>
                  <CopyButton text={sections.testing.python_test_code} label="Copy Tests" />
                </div>

                {problem.test_summary ? (
                  <div
                    className={cn(
                      'space-y-2 rounded-xl border p-4 text-xs sm:text-sm',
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
                        {problem.test_summary.passed_count} passed,{' '}
                        {problem.test_summary.failed_count} failed •{' '}
                        {problem.test_summary.duration_ms}ms
                      </span>
                    </div>
                    {problem.test_summary.stdout || problem.test_summary.stderr ? (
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
                <div className="grid gap-3 md:grid-cols-3 text-xs text-[var(--fg-muted)]">
                  <div className="surface-muted rounded-xl p-3">
                    <div className="font-semibold text-[var(--fg)]">Example Tests</div>
                    <ul className="mt-1 list-disc space-y-1 pl-4">
                      {sections.testing.example_tests_summary.map((t, idx) => (
                        <li key={idx}>{t}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="surface-muted rounded-xl p-3">
                    <div className="font-semibold text-[var(--fg)]">Edge-Case Tests</div>
                    <ul className="mt-1 list-disc space-y-1 pl-4">
                      {sections.testing.edge_case_tests_summary.map((t, idx) => (
                        <li key={idx}>{t}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="surface-muted rounded-xl p-3">
                    <div className="font-semibold text-[var(--fg)]">Custom &amp; Stress Checks</div>
                    <ul className="mt-1 list-disc space-y-1 pl-4">
                      {sections.testing.custom_and_constraint_checks.map((t, idx) => (
                        <li key={idx}>{t}</li>
                      ))}
                    </ul>
                  </div>
                </div>
                <p className="text-xs text-[var(--fg-muted)]">
                  <strong>Verification:</strong> {sections.testing.expected_vs_actual_verification}
                </p>
                <pre className="code-surface overflow-x-auto rounded-xl p-4 font-mono text-xs leading-relaxed">
                  <code>{sections.testing.python_test_code}</code>
                </pre>
              </section>

              {/* 12. Optimization and Problem-Solving Skills */}
              <section className="surface-card space-y-4 rounded-2xl p-6">
                <h2 className="text-lg font-bold">12. Optimization and Problem-Solving Skills</h2>
                <div className="grid gap-3 md:grid-cols-2 text-xs">
                  <div className="surface-muted rounded-xl p-3.5 space-y-1">
                    <div className="font-semibold">Can It Be Optimized Further?</div>
                    <p className="text-[var(--fg-muted)]">
                      {sections.optimization.can_be_optimized_further}
                    </p>
                  </div>
                  <div className="surface-muted rounded-xl p-3.5 space-y-1">
                    <div className="font-semibold">Reducing Unnecessary Iterations</div>
                    <p className="text-[var(--fg-muted)]">
                      {sections.optimization.reducing_unnecessary_iterations}
                    </p>
                  </div>
                  <div className="surface-muted rounded-xl p-3.5 space-y-1">
                    <div className="font-semibold">Avoiding Extra Space</div>
                    <p className="text-[var(--fg-muted)]">
                      {sections.optimization.avoiding_extra_space}
                    </p>
                  </div>
                  <div className="surface-muted rounded-xl p-3.5 space-y-1">
                    <div className="font-semibold">Time vs Space Trade-Offs</div>
                    <p className="text-[var(--fg-muted)]">
                      {sections.optimization.time_space_tradeoffs}
                    </p>
                  </div>
                </div>
                <p className="text-xs text-[var(--fg-muted)]">
                  <strong>Brute-Force vs Optimal:</strong>{' '}
                  {sections.optimization.brute_vs_optimal_comparison}
                </p>
                <div className="grid gap-4 md:grid-cols-2 text-xs sm:text-sm">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                      Reusable Patterns
                    </h3>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-[var(--fg-muted)]">
                      {sections.optimization.reusable_patterns.map((p, idx) => (
                        <li key={idx}>{p}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                      Follow-Up Variants
                    </h3>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-[var(--fg-muted)]">
                      {sections.optimization.follow_up_variants.map((f, idx) => (
                        <li key={idx}>{f}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </section>
            </div>
          ) : null}

          {/* 13. Learning and Retention */}
          <section className="surface-card space-y-4 rounded-2xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Lightbulb className="h-5 w-5 text-amber-400" />
                <h2 className="text-lg font-bold">13. Learning and Retention</h2>
              </div>
              <span className="rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1 text-xs font-medium text-indigo-400">
                Pattern: {sections.retention.pattern_identified}
              </span>
            </div>

            <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 p-4 text-sm font-medium">
              <strong>One-Liner Takeaway:</strong> {sections.retention.one_liner}
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                  Solve &amp; Recode Independently Checklist
                </h3>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-xs sm:text-sm text-[var(--fg-muted)]">
                  {sections.retention.solve_without_looking_checklist.map((t, idx) => (
                    <li key={idx}>{t}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                  Important Observations
                </h3>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-xs sm:text-sm text-[var(--fg-muted)]">
                  {sections.retention.important_observations.map((m, idx) => (
                    <li key={idx}>{m}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="surface-muted rounded-xl p-4 text-xs sm:text-sm">
              <strong>When Revisiting in a Few Days:</strong> {sections.retention.revisit_guide}
            </div>

            {sections.retention.similar_problems.length > 0 ? (
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                  Similar Problems to Practice
                </h3>
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {sections.retention.similar_problems.map((sp, idx) => (
                    <div key={idx} className="surface-muted rounded-xl p-3 text-xs">
                      <div className="font-semibold text-[var(--fg)]">
                        {sp.number ? `#${sp.number} ` : ''}
                        {sp.title}
                      </div>
                      <p className="mt-1 text-[var(--fg-muted)]">{sp.why_similar}</p>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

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
