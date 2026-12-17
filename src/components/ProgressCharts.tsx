import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Coins,
  Cpu,
  Database,
  RefreshCw,
} from 'lucide-react';
import type { ProgressDashboardData } from '@/lib/catalog-queries';
import { cn, formatNumber, formatRelativeDate, formatUsd, statusBadgeLabel } from '@/lib/utils';

export function ProgressCharts({ data }: { data: ProgressDashboardData }) {
  const total = data.catalogTotalCount;
  const tested = data.statusCounts['tested'] ?? 0;
  const needsReview = data.statusCounts['needs-review'] ?? 0;
  const generating = data.statusCounts['generating'] ?? 0;
  const failed = data.statusCounts['failed'] ?? 0;
  const pending = data.statusCounts['pending'] ?? 0;
  const publishedTotal = tested + needsReview;

  const pctTested = total > 0 ? ((tested / total) * 100).toFixed(1) : '0.0';
  const pctReview = total > 0 ? ((needsReview / total) * 100).toFixed(1) : '0.0';
  const pctPublished = total > 0 ? ((publishedTotal / total) * 100).toFixed(1) : '0.0';

  return (
    <div className="space-y-6">
      <section className="surface-card rounded-2xl p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-400">
              <Activity className="h-3.5 w-3.5" />
              Public Generation Pipeline Telemetry
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
              Automated Content Generation Progress
            </h1>
            <p className="mt-1 text-sm text-[var(--fg-muted)]">
              Scheduled GitHub Actions generate original 13-section guides, test Python solutions in
              an isolated zero-network sandbox, and publish results to Neon Postgres.
            </p>
          </div>
          <Link
            href="/progress"
            className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg-muted)] px-4 py-2 text-sm font-medium hover:border-indigo-500/50"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh Stats
          </Link>
        </div>

        {/* Stacked Progress Bar */}
        <div className="mt-6">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="font-medium">
              Overall Published: <strong>{formatNumber(publishedTotal)}</strong> /{' '}
              <strong>{formatNumber(total)}</strong> ({pctPublished}%)
            </span>
            <span className="text-xs text-[var(--fg-muted)]">
              Catalog synced: {formatRelativeDate(data.settings.catalogSyncedAt)} (
              {data.settings.catalogSource})
            </span>
          </div>
          <div className="flex h-4 w-full overflow-hidden rounded-full border border-[var(--border)] bg-[var(--bg-muted)]">
            <div
              style={{ width: `${total > 0 ? (tested / total) * 100 : 0}%` }}
              className="bg-emerald-500 transition-all"
              title={`Tested: ${tested}`}
            />
            <div
              style={{ width: `${total > 0 ? (needsReview / total) * 100 : 0}%` }}
              className="bg-amber-500 transition-all"
              title={`Needs Review: ${needsReview}`}
            />
            <div
              style={{ width: `${total > 0 ? (generating / total) * 100 : 0}%` }}
              className="bg-indigo-500 transition-all"
              title={`Generating: ${generating}`}
            />
          </div>
          <div className="mt-2.5 flex flex-wrap gap-4 text-xs text-[var(--fg-muted)]">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
              Tested ({pctTested}%)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
              Needs Review ({pctReview}%)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[var(--border)]" />
              Queued / Retry ({formatNumber(pending + failed + generating)})
            </span>
          </div>
        </div>
      </section>

      {/* KPI Grid */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-[var(--fg-muted)]">
            <span>Exact Catalog Size</span>
            <Database className="h-4 w-4 text-indigo-400" />
          </div>
          <div className="mt-2 text-3xl font-bold tabular-nums">{formatNumber(total)}</div>
          <p className="mt-1 text-xs text-[var(--fg-muted)]">
            Metadata synced from MIT index tables
          </p>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-emerald-500">
            <span>Tested & Verified</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-3xl font-bold tabular-nums text-emerald-500">
            {formatNumber(tested)}
          </div>
          <p className="mt-1 text-xs text-[var(--fg-muted)]">
            Passed isolated sandbox execution + 13-section validation
          </p>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-amber-500">
            <span>Needs Review</span>
            <AlertTriangle className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 text-3xl font-bold tabular-nums text-amber-500">
            {formatNumber(needsReview)}
          </div>
          <p className="mt-1 text-xs text-[var(--fg-muted)]">
            Flagged on failed tests or uncertain problem recall
          </p>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-[var(--fg-muted)]">
            <span>Spend & Token Ledger</span>
            <Coins className="h-4 w-4 text-indigo-400" />
          </div>
          <div className="mt-2 text-3xl font-bold tabular-nums">
            {formatUsd(data.usageTotals.billedCostUsd)}{' '}
            <span className="text-sm font-normal text-[var(--fg-muted)]">
              / {formatUsd(data.settings.spendLimitUsd)} cap
            </span>
          </div>
          <p className="mt-1 text-xs text-[var(--fg-muted)]">
            {data.settings.freeTierOnly ? 'Free-tier enforced • ' : ''}
            {formatNumber(data.usageTotals.totalTokens)} tokens (est. value{' '}
            {formatUsd(data.usageTotals.estimatedCostUsd)})
          </p>
        </div>
      </section>

      {/* Budget & Difficulty Breakdown */}
      <section className="grid gap-6 lg:grid-cols-2">
        <div className="surface-card rounded-2xl p-5">
          <h2 className="text-base font-semibold">Progress by Difficulty</h2>
          <div className="mt-4 space-y-4">
            {data.difficultyBreakdown.map((row) => {
              const donePct = row.total > 0 ? ((row.tested / row.total) * 100).toFixed(1) : '0.0';
              return (
                <div key={row.difficulty} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium">{row.difficulty}</span>
                    <span className="text-xs text-[var(--fg-muted)]">
                      {formatNumber(row.tested)} tested • {formatNumber(row.needs_review)} review •{' '}
                      {formatNumber(row.total)} total ({donePct}%)
                    </span>
                  </div>
                  <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-muted)]">
                    <div
                      style={{ width: `${row.total > 0 ? (row.tested / row.total) * 100 : 0}%` }}
                      className="bg-emerald-500"
                    />
                    <div
                      style={{
                        width: `${row.total > 0 ? (row.needs_review / row.total) * 100 : 0}%`,
                      }}
                      className="bg-amber-500"
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {data.topPatterns.length > 0 ? (
            <div className="mt-6 border-t border-[var(--border)] pt-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                Top Patterns Covered
              </h3>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {data.topPatterns.map((p) => (
                  <Link
                    key={p.name}
                    href={`/?pattern=${encodeURIComponent(p.name)}`}
                    className="rounded-lg border border-[var(--border)] bg-[var(--bg-muted)] px-2.5 py-1 text-xs font-medium hover:border-indigo-500/50"
                  >
                    {p.name} <span className="text-[var(--fg-muted)]">({p.count})</span>
                  </Link>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        <div className="surface-card rounded-2xl p-5">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <Cpu className="h-4 w-4 text-indigo-400" />
            Rate Limits & Token Accounting
          </h2>
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div className="surface-muted rounded-xl p-3">
              <dt className="text-xs text-[var(--fg-muted)]">API Mode</dt>
              <dd className="mt-1 font-semibold">
                {data.settings.freeTierOnly ? 'Free Tier Only ($0)' : 'Budgeted Paid Tier'}
              </dd>
            </div>
            <div className="surface-muted rounded-xl p-3">
              <dt className="text-xs text-[var(--fg-muted)]">Today&apos;s Requests (UTC)</dt>
              <dd className="mt-1 font-semibold tabular-nums">
                {formatNumber(data.usageTotals.callsToday)} /{' '}
                {formatNumber(data.settings.dailyRequestLimit)}
              </dd>
            </div>
            <div className="surface-muted rounded-xl p-3">
              <dt className="text-xs text-[var(--fg-muted)]">Prompt Tokens</dt>
              <dd className="mt-1 font-semibold tabular-nums">
                {formatNumber(data.usageTotals.promptTokens)}
              </dd>
            </div>
            <div className="surface-muted rounded-xl p-3">
              <dt className="text-xs text-[var(--fg-muted)]">Output Tokens</dt>
              <dd className="mt-1 font-semibold tabular-nums">
                {formatNumber(data.usageTotals.completionTokens)}
              </dd>
            </div>
          </dl>

          {data.recentNeedsReview.length > 0 ? (
            <div className="mt-5 border-t border-[var(--border)] pt-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-500">
                  Recent Unreviewed Items
                </h3>
                <Link
                  href="/?status=needs-review"
                  className="text-xs font-medium text-indigo-400 hover:underline"
                >
                  View all
                </Link>
              </div>
              <ul className="mt-2.5 space-y-2 text-xs">
                {data.recentNeedsReview.slice(0, 6).map((item) => (
                  <li
                    key={item.slug}
                    className="flex items-start justify-between gap-2 rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2"
                  >
                    <div>
                      <Link
                        href={`/problems/${item.slug}`}
                        className="font-semibold text-[var(--fg)] hover:underline"
                      >
                        #{item.number} {item.title}
                      </Link>
                      {item.review_reason ? (
                        <p className="mt-0.5 text-[var(--fg-muted)]">{item.review_reason}</p>
                      ) : null}
                    </div>
                    <span className="shrink-0 text-[var(--fg-muted)]">{item.difficulty}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </section>

      {/* Recent Runs Table */}
      <section className="surface-card overflow-hidden rounded-2xl">
        <div className="border-b border-[var(--border)] px-5 py-4">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <Clock className="h-4 w-4 text-indigo-400" />
            Recent GitHub Actions Runs
          </h2>
        </div>

        {data.recentRuns.length === 0 ? (
          <div className="p-6 text-sm text-[var(--fg-muted)]">
            No generation runs recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--bg-muted)]/60 text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                  <th className="px-4 py-3">Run</th>
                  <th className="px-4 py-3">Model</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Tested</th>
                  <th className="px-4 py-3">Review</th>
                  <th className="px-4 py-3">Failed</th>
                  <th className="px-4 py-3">Tokens</th>
                  <th className="px-4 py-3">Billed</th>
                  <th className="px-4 py-3">Started</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {data.recentRuns.map((run) => (
                  <tr key={run.id} className="hover:bg-[var(--bg-muted)]/40">
                    <td className="px-4 py-3 font-mono text-xs">
                      #{run.id} ({run.trigger_type})
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{run.model_used}</td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          'rounded-full border px-2 py-0.5 text-xs font-medium capitalize',
                          run.status === 'completed'
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500'
                            : run.status === 'stopped_budget'
                              ? 'border-amber-500/30 bg-amber-500/10 text-amber-500'
                              : run.status === 'failed'
                                ? 'border-rose-500/30 bg-rose-500/10 text-rose-500'
                                : 'border-indigo-500/30 bg-indigo-500/10 text-indigo-400'
                        )}
                      >
                        {statusBadgeLabel(run.status) === 'Queued' ? run.status : run.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 tabular-nums text-emerald-500">{run.tested_count}</td>
                    <td className="px-4 py-3 tabular-nums text-amber-500">
                      {run.needs_review_count}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-rose-500">{run.failed_count}</td>
                    <td className="px-4 py-3 tabular-nums">{formatNumber(run.total_tokens)}</td>
                    <td className="px-4 py-3 tabular-nums">{formatUsd(run.billed_cost_usd)}</td>
                    <td className="px-4 py-3 text-xs text-[var(--fg-muted)]">
                      {formatRelativeDate(run.started_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
