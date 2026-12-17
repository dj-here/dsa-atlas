import {
  pgTable,
  serial,
  integer,
  text,
  boolean,
  timestamp,
  jsonb,
  numeric,
  bigint,
} from 'drizzle-orm/pg-core';
import type { ProblemSections, TestSummary } from '@/lib/sections';

export const problems = pgTable('problems', {
  id: serial('id').primaryKey(),
  number: integer('number').notNull().unique(),
  title: text('title').notNull(),
  slug: text('slug').notNull().unique(),
  difficulty: text('difficulty').$type<'Easy' | 'Medium' | 'Hard'>().notNull(),
  topics: text('topics').array().notNull().default([]),
  originalLink: text('original_link').notNull(),
  isPremium: boolean('is_premium').notNull().default(false),
  catalogSource: text('catalog_source').notNull().default('kamyu104/LeetCode-Solutions (MIT)'),
  primaryPattern: text('primary_pattern'),
  status: text('status')
    .$type<'pending' | 'generating' | 'tested' | 'needs-review' | 'failed'>()
    .notNull()
    .default('pending'),
  reviewReason: text('review_reason'),
  confidenceLevel: text('confidence_level').$type<'high' | 'uncertain' | null>(),
  isTitleGuess: boolean('is_title_guess').notNull().default(false),
  sectionsJson: jsonb('sections_json').$type<ProblemSections | null>(),
  pythonCode: text('python_code'),
  testCode: text('test_code'),
  testSummary: jsonb('test_summary').$type<TestSummary | null>(),
  modelUsed: text('model_used'),
  attempts: integer('attempts').notNull().default(0),
  lockedAt: timestamp('locked_at', { withTimezone: true }),
  generatedAt: timestamp('generated_at', { withTimezone: true }),
  publishedAt: timestamp('published_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const generationRuns = pgTable('generation_runs', {
  id: serial('id').primaryKey(),
  githubRunId: text('github_run_id'),
  triggerType: text('trigger_type').notNull().default('schedule'),
  modelUsed: text('model_used').notNull(),
  status: text('status')
    .$type<'running' | 'completed' | 'partial' | 'stopped_budget' | 'failed'>()
    .notNull()
    .default('running'),
  batchSize: integer('batch_size').notNull().default(0),
  attemptedCount: integer('attempted_count').notNull().default(0),
  testedCount: integer('tested_count').notNull().default(0),
  needsReviewCount: integer('needs_review_count').notNull().default(0),
  failedCount: integer('failed_count').notNull().default(0),
  promptTokens: bigint('prompt_tokens', { mode: 'number' }).notNull().default(0),
  completionTokens: bigint('completion_tokens', { mode: 'number' }).notNull().default(0),
  totalTokens: bigint('total_tokens', { mode: 'number' }).notNull().default(0),
  estimatedCostUsd: numeric('estimated_cost_usd', { precision: 12, scale: 6 }).notNull().default('0'),
  billedCostUsd: numeric('billed_cost_usd', { precision: 12, scale: 6 }).notNull().default('0'),
  notes: text('notes'),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp('finished_at', { withTimezone: true }),
});

export const tokenUsageLogs = pgTable('token_usage_logs', {
  id: serial('id').primaryKey(),
  runId: integer('run_id').references(() => generationRuns.id, { onDelete: 'set null' }),
  problemNumber: integer('problem_number'),
  problemSlug: text('problem_slug'),
  provider: text('provider').notNull().default('google-gemini'),
  model: text('model').notNull(),
  promptTokens: integer('prompt_tokens').notNull().default(0),
  completionTokens: integer('completion_tokens').notNull().default(0),
  totalTokens: integer('total_tokens').notNull().default(0),
  estimatedCostUsd: numeric('estimated_cost_usd', { precision: 12, scale: 6 }).notNull().default('0'),
  billedCostUsd: numeric('billed_cost_usd', { precision: 12, scale: 6 }).notNull().default('0'),
  freeTierMode: boolean('free_tier_mode').notNull().default(true),
  httpStatus: integer('http_status'),
  success: boolean('success').notNull().default(true),
  errorMessage: text('error_message'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const pipelineSettings = pgTable('pipeline_settings', {
  id: integer('id').primaryKey().default(1),
  spendLimitUsd: numeric('spend_limit_usd', { precision: 12, scale: 6 }).notNull().default('0'),
  freeTierOnly: boolean('free_tier_only').notNull().default(true),
  dailyRequestLimit: integer('daily_request_limit').notNull().default(400),
  rpmLimit: integer('rpm_limit').notNull().default(8),
  catalogTotalCount: integer('catalog_total_count').notNull().default(0),
  catalogSource: text('catalog_source').notNull().default('kamyu104/LeetCode-Solutions (MIT)'),
  catalogSyncedAt: timestamp('catalog_synced_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
