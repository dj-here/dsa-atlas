import { getSql } from '@/db';
import type { ProblemSections, TestSummary } from '@/lib/sections';

export interface ProblemListItem {
  id: number;
  number: number;
  title: string;
  slug: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  topics: string[];
  original_link: string;
  is_premium: boolean;
  primary_pattern: string | null;
  status: 'pending' | 'generating' | 'tested' | 'needs-review' | 'failed';
  review_reason: string | null;
  published_at: string | null;
}

export interface ProblemDetail extends ProblemListItem {
  catalog_source: string;
  confidence_level: 'high' | 'uncertain' | null;
  is_title_guess: boolean;
  sections_json: ProblemSections | null;
  python_code: string | null;
  test_code: string | null;
  test_summary: TestSummary | null;
  model_used: string | null;
  attempts: number;
  generated_at: string | null;
}

export interface NeighborProblem {
  number: number;
  title: string;
  slug: string;
  status: string;
}

export interface CatalogFilters {
  q?: string;
  difficulty?: string;
  topic?: string;
  pattern?: string;
  status?: string;
  numbers?: number[];
  page?: number;
  limit?: number;
}

export interface CatalogResult {
  items: ProblemListItem[];
  totalFiltered: number;
  page: number;
  limit: number;
  totalPages: number;
  catalogTotalCount: number;
  facets: {
    topics: Array<{ name: string; count: number }>;
    patterns: Array<{ name: string; count: number }>;
    statusCounts: Record<string, number>;
    difficultyCounts: Record<string, number>;
  };
  dbReady: boolean;
}

export async function getCatalogPage(filters: CatalogFilters): Promise<CatalogResult> {
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(10, Number(filters.limit) || 25));
  const offset = (page - 1) * limit;

  try {
    const sql = getSql();

    const conditions: string[] = [];
    const params: unknown[] = [];

    const addParam = (val: unknown): string => {
      params.push(val);
      return `$${params.length}`;
    };

    const q = (filters.q ?? '').trim();
    if (q) {
      const pLike = addParam(`%${q}%`);
      const maybeNum = /^\d+$/.test(q) ? Number(q) : null;
      if (maybeNum !== null) {
        const pNum = addParam(maybeNum);
        conditions.push(
          `(number = ${pNum} OR number::text ILIKE ${pLike} OR title ILIKE ${pLike} OR slug ILIKE ${pLike} OR COALESCE(primary_pattern, '') ILIKE ${pLike})`
        );
      } else {
        conditions.push(
          `(title ILIKE ${pLike} OR slug ILIKE ${pLike} OR COALESCE(primary_pattern, '') ILIKE ${pLike} OR array_to_string(topics, ' ') ILIKE ${pLike})`
        );
      }
    }

    if (filters.difficulty && ['Easy', 'Medium', 'Hard'].includes(filters.difficulty)) {
      const p = addParam(filters.difficulty);
      conditions.push(`difficulty = ${p}`);
    }

    if (filters.topic) {
      const p = addParam(filters.topic);
      conditions.push(`${p} = ANY(topics)`);
    }

    if (filters.pattern) {
      const p = addParam(filters.pattern);
      conditions.push(`primary_pattern = ${p}`);
    }

    if (
      filters.status &&
      ['pending', 'generating', 'tested', 'needs-review', 'failed'].includes(filters.status)
    ) {
      const p = addParam(filters.status);
      conditions.push(`status = ${p}`);
    }

    if (filters.numbers && filters.numbers.length > 0) {
      const p = addParam(filters.numbers);
      conditions.push(`number = ANY(${p}::int[])`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const countQuery = `SELECT COUNT(*)::int AS total FROM problems ${whereClause}`;
    const listQuery = `
      SELECT
        id, number, title, slug, difficulty, topics, original_link,
        is_premium, primary_pattern, status, review_reason, published_at
      FROM problems
      ${whereClause}
      ORDER BY number ASC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}
    `;

    const [
      countRows,
      itemsRows,
      statusRows,
      difficultyRows,
      topicRows,
      patternRows,
    ] = await Promise.all([
      sql.query(countQuery, params) as Promise<Array<{ total: number }>>,
      sql.query(listQuery, [...params, limit, offset]) as Promise<ProblemListItem[]>,
      sql.query(`SELECT status, COUNT(*)::int AS count FROM problems GROUP BY status`) as Promise<
        Array<{ status: string; count: number }>
      >,
      sql.query(
        `SELECT difficulty, COUNT(*)::int AS count FROM problems GROUP BY difficulty`
      ) as Promise<Array<{ difficulty: string; count: number }>>,
      sql.query(
        `SELECT t AS name, COUNT(*)::int AS count FROM problems, UNNEST(topics) AS t GROUP BY t ORDER BY count DESC, t ASC LIMIT 80`
      ) as Promise<Array<{ name: string; count: number }>>,
      sql.query(
        `SELECT primary_pattern AS name, COUNT(*)::int AS count FROM problems WHERE primary_pattern IS NOT NULL AND primary_pattern <> '' GROUP BY primary_pattern ORDER BY count DESC, primary_pattern ASC LIMIT 60`
      ) as Promise<Array<{ name: string; count: number }>>,
    ]);

    const totalFiltered = countRows[0]?.total ?? 0;
    const totalPages = Math.max(1, Math.ceil(totalFiltered / limit));

    const statusCounts: Record<string, number> = {};
    let catalogTotalCount = 0;
    for (const r of statusRows) {
      statusCounts[r.status] = r.count;
      catalogTotalCount += r.count;
    }

    const difficultyCounts: Record<string, number> = {};
    for (const r of difficultyRows) {
      difficultyCounts[r.difficulty] = r.count;
    }

    return {
      items: itemsRows,
      totalFiltered,
      page: Math.min(page, totalPages),
      limit,
      totalPages,
      catalogTotalCount,
      facets: {
        topics: topicRows,
        patterns: patternRows,
        statusCounts,
        difficultyCounts,
      },
      dbReady: true,
    };
  } catch (err) {
    console.error('getCatalogPage query error:', err);
    return {
      items: [],
      totalFiltered: 0,
      page: 1,
      limit,
      totalPages: 1,
      catalogTotalCount: 0,
      facets: {
        topics: [],
        patterns: [],
        statusCounts: {},
        difficultyCounts: {},
      },
      dbReady: false,
    };
  }
}

export async function getProblemBySlug(slug: string): Promise<{
  problem: ProblemDetail | null;
  prev: NeighborProblem | null;
  next: NeighborProblem | null;
}> {
  try {
    const sql = getSql();
    const rows = (await sql.query(
      `SELECT
        id, number, title, slug, difficulty, topics, original_link, is_premium,
        catalog_source, primary_pattern, status, review_reason, confidence_level,
        is_title_guess, sections_json, python_code, test_code, test_summary,
        model_used, attempts, generated_at, published_at
      FROM problems
      WHERE slug = $1
      LIMIT 1`,
      [slug]
    )) as ProblemDetail[];

    const problem = rows[0] ?? null;
    if (!problem) {
      return { problem: null, prev: null, next: null };
    }

    const [prevRows, nextRows] = await Promise.all([
      sql.query(
        `SELECT number, title, slug, status FROM problems WHERE number < $1 ORDER BY number DESC LIMIT 1`,
        [problem.number]
      ) as Promise<NeighborProblem[]>,
      sql.query(
        `SELECT number, title, slug, status FROM problems WHERE number > $1 ORDER BY number ASC LIMIT 1`,
        [problem.number]
      ) as Promise<NeighborProblem[]>,
    ]);

    return {
      problem,
      prev: prevRows[0] ?? null,
      next: nextRows[0] ?? null,
    };
  } catch (err) {
    console.error('getProblemBySlug error:', err);
    return { problem: null, prev: null, next: null };
  }
}

export interface ProgressDashboardData {
  dbReady: boolean;
  catalogTotalCount: number;
  statusCounts: Record<string, number>;
  difficultyBreakdown: Array<{
    difficulty: string;
    total: number;
    tested: number;
    needs_review: number;
    pending: number;
    failed: number;
  }>;
  topPatterns: Array<{ name: string; count: number }>;
  usageTotals: {
    totalCalls: number;
    successfulCalls: number;
    callsToday: number;
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    estimatedCostUsd: number;
    billedCostUsd: number;
  };
  settings: {
    spendLimitUsd: number;
    freeTierOnly: boolean;
    dailyRequestLimit: number;
    rpmLimit: number;
    catalogSource: string;
    catalogSyncedAt: string | null;
  };
  recentRuns: Array<{
    id: number;
    github_run_id: string | null;
    trigger_type: string;
    model_used: string;
    status: string;
    batch_size: number;
    attempted_count: number;
    tested_count: number;
    needs_review_count: number;
    failed_count: number;
    total_tokens: number;
    estimated_cost_usd: string;
    billed_cost_usd: string;
    notes: string | null;
    started_at: string;
    finished_at: string | null;
  }>;
  recentNeedsReview: Array<{
    number: number;
    title: string;
    slug: string;
    difficulty: string;
    review_reason: string | null;
  }>;
}

export async function getPublicProgressStats(): Promise<ProgressDashboardData> {
  try {
    const sql = getSql();

    const [
      statusRows,
      diffRows,
      patternRows,
      usageRows,
      todayUsageRows,
      settingsRows,
      runRows,
      reviewRows,
    ] = await Promise.all([
      sql.query(`SELECT status, COUNT(*)::int AS count FROM problems GROUP BY status`) as Promise<
        Array<{ status: string; count: number }>
      >,
      sql.query(`
        SELECT
          difficulty,
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE status = 'tested')::int AS tested,
          COUNT(*) FILTER (WHERE status = 'needs-review')::int AS needs_review,
          COUNT(*) FILTER (WHERE status = 'pending')::int AS pending,
          COUNT(*) FILTER (WHERE status = 'failed')::int AS failed
        FROM problems
        GROUP BY difficulty
        ORDER BY CASE difficulty WHEN 'Easy' THEN 1 WHEN 'Medium' THEN 2 ELSE 3 END
      `) as Promise<ProgressDashboardData['difficultyBreakdown']>,
      sql.query(
        `SELECT primary_pattern AS name, COUNT(*)::int AS count FROM problems WHERE primary_pattern IS NOT NULL AND primary_pattern <> '' GROUP BY primary_pattern ORDER BY count DESC LIMIT 12`
      ) as Promise<Array<{ name: string; count: number }>>,
      sql.query(`
        SELECT
          COUNT(*)::int AS total_calls,
          COUNT(*) FILTER (WHERE success = TRUE)::int AS successful_calls,
          COALESCE(SUM(prompt_tokens), 0)::bigint AS prompt_tokens,
          COALESCE(SUM(completion_tokens), 0)::bigint AS completion_tokens,
          COALESCE(SUM(total_tokens), 0)::bigint AS total_tokens,
          COALESCE(SUM(estimated_cost_usd), 0)::numeric AS estimated_cost_usd,
          COALESCE(SUM(billed_cost_usd), 0)::numeric AS billed_cost_usd
        FROM token_usage_logs
      `) as Promise<
        Array<{
          total_calls: number;
          successful_calls: number;
          prompt_tokens: string;
          completion_tokens: string;
          total_tokens: string;
          estimated_cost_usd: string;
          billed_cost_usd: string;
        }>
      >,
      sql.query(
        `SELECT COUNT(*)::int AS calls_today FROM token_usage_logs WHERE created_at >= date_trunc('day', NOW() AT TIME ZONE 'UTC')`
      ) as Promise<Array<{ calls_today: number }>>,
      sql.query(`SELECT * FROM pipeline_settings WHERE id = 1 LIMIT 1`) as Promise<
        Array<{
          spend_limit_usd: string;
          free_tier_only: boolean;
          daily_request_limit: number;
          rpm_limit: number;
          catalog_total_count: number;
          catalog_source: string;
          catalog_synced_at: string | null;
        }>
      >,
      sql.query(
        `SELECT id, github_run_id, trigger_type, model_used, status, batch_size, attempted_count, tested_count, needs_review_count, failed_count, total_tokens, estimated_cost_usd, billed_cost_usd, notes, started_at, finished_at FROM generation_runs ORDER BY started_at DESC LIMIT 20`
      ) as Promise<ProgressDashboardData['recentRuns']>,
      sql.query(
        `SELECT number, title, slug, difficulty, review_reason FROM problems WHERE status = 'needs-review' ORDER BY updated_at DESC LIMIT 15`
      ) as Promise<ProgressDashboardData['recentNeedsReview']>,
    ]);

    const statusCounts: Record<string, number> = {};
    let totalInDb = 0;
    for (const r of statusRows) {
      statusCounts[r.status] = r.count;
      totalInDb += r.count;
    }

    const usage = usageRows[0];
    const cfg = settingsRows[0];

    return {
      dbReady: true,
      catalogTotalCount: totalInDb || cfg?.catalog_total_count || 0,
      statusCounts,
      difficultyBreakdown: diffRows,
      topPatterns: patternRows,
      usageTotals: {
        totalCalls: usage?.total_calls ?? 0,
        successfulCalls: usage?.successful_calls ?? 0,
        callsToday: todayUsageRows[0]?.calls_today ?? 0,
        promptTokens: Number(usage?.prompt_tokens ?? 0),
        completionTokens: Number(usage?.completion_tokens ?? 0),
        totalTokens: Number(usage?.total_tokens ?? 0),
        estimatedCostUsd: Number(usage?.estimated_cost_usd ?? 0),
        billedCostUsd: Number(usage?.billed_cost_usd ?? 0),
      },
      settings: {
        spendLimitUsd: Number(cfg?.spend_limit_usd ?? 0),
        freeTierOnly: cfg?.free_tier_only ?? true,
        dailyRequestLimit: cfg?.daily_request_limit ?? 400,
        rpmLimit: cfg?.rpm_limit ?? 8,
        catalogSource: cfg?.catalog_source ?? 'kamyu104/LeetCode-Solutions (MIT)',
        catalogSyncedAt: cfg?.catalog_synced_at ?? null,
      },
      recentRuns: runRows,
      recentNeedsReview: reviewRows,
    };
  } catch (err) {
    console.error('getPublicProgressStats error:', err);
    return {
      dbReady: false,
      catalogTotalCount: 0,
      statusCounts: {},
      difficultyBreakdown: [],
      topPatterns: [],
      usageTotals: {
        totalCalls: 0,
        successfulCalls: 0,
        callsToday: 0,
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        estimatedCostUsd: 0,
        billedCostUsd: 0,
      },
      settings: {
        spendLimitUsd: 0,
        freeTierOnly: true,
        dailyRequestLimit: 400,
        rpmLimit: 8,
        catalogSource: 'kamyu104/LeetCode-Solutions (MIT)',
        catalogSyncedAt: null,
      },
      recentRuns: [],
      recentNeedsReview: [],
    };
  }
}
