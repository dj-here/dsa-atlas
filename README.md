# DSA Atlas

An automated, cloud-native DSA learning platform covering the full LeetCode catalog with **original 13-section Python 3 study guides**, **isolated zero-network test verification**, **Neon Postgres** storage, **Next.js (App Router)** on **Vercel**, and **GitHub Actions** CI/generation pipelines.

## Architecture

- **Frontend & API (`src/`)**: Next.js 16 App Router, TypeScript, Tailwind CSS v4, `@neondatabase/serverless` + Drizzle ORM.
  - `/` — Searchable, filterable (`difficulty`, `topic`, `pattern`, `status`, browser revision queue), paginated problem catalog.
  - `/problems/[slug]` — Complete 13-section study guide with hidden-by-default solutions, interactive flashcards, Prev/Next navigation, `needs-review` warning banners, and browser-saved progress + spaced-repetition revision reminders (`localStorage`).
  - `/progress` — Public generation progress dashboard tracking exact catalog size, verification statuses, token usage, cost vs spending limit, and recent GitHub Actions runs.
- **Database (`drizzle/`)**: Neon Serverless Postgres with idempotent SQL migrations (`npm run db:migrate`).
- **Generation & Verification Pipeline (`scripts/pipeline/` & `.github/workflows/generate-problems.yml`)**:
  1. `prepare-and-generate` *(has `DATABASE_URL` & `GEMINI_API_KEY`)*: Syncs catalog metadata from MIT-licensed `kamyu104/LeetCode-Solutions`, enforces `SPEND_LIMIT_USD` (`$0` / `FREE_TIER_ONLY=true` by default) and RPM/daily quotas, claims pending/retryable problems, generates original 13-section guides via Gemini, and logs every API call's token usage and cost.
  2. `sandbox-test` *(zero secrets, Docker `--network=none`, `--read-only`, `--cap-drop=ALL`)*: Audits AST and runs generated Python solutions + tests in an isolated container.
  3. `publish-results` *(has `DATABASE_URL`)*: Publishes as `tested` only when all 13 sections validate, confidence is `high` (never guessed from title), and sandbox tests pass; otherwise publishes as `needs-review`.

## Attribution & Content Policy

Catalog index metadata (`number`, `title`, `slug`, `difficulty`, `topics`, `is_premium`, `original_link`) is sourced from [`kamyu104/LeetCode-Solutions`](https://github.com/kamyu104/LeetCode-Solutions) (MIT License). See [ATTRIBUTION.md](./ATTRIBUTION.md). No problem statements, examples, constraints, editorials, or community solutions are copied.
