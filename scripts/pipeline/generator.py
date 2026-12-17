"""
Job 1 (has secrets): Claim pending/retryable problems from Neon, call Gemini API with
multi-model free-tier rotation, rate limiting & retries, enforce spend cap, log every API
call, and write candidates.json (without any secrets) for the isolated sandbox job.
"""

from __future__ import annotations

import argparse
import ast
import json
import os
import random
import re
import time
from decimal import Decimal
from pathlib import Path
from typing import Any

import psycopg
import requests

from catalog_sync import sync_to_neon
from pricing import (
    BudgetState,
    calculate_token_costs,
    check_can_make_call,
    discover_gemini_models,
)
from schema import GeneratedProblemPayload, build_gemini_response_schema

SYSTEM_PROMPT = """You are an expert algorithms & Python instructor writing completely original educational material for DSA Atlas.

STRICT RULES:
1. NEVER copy, paraphrase closely, or reproduce LeetCode problem statements, official examples, exact constraints text, official editorials, or community solutions. Write every explanation, scenario, example, edge case, Python implementation, and test case completely originally.
2. NEVER guess a problem from its title alone. If you are not completely certain about the exact mathematical/algorithmic problem behind the given number, title, slug, and topics (for instance, recent problems, locked/premium problems you do not reliably know, or ambiguous titles), you MUST set confidence_level="uncertain", is_title_guess=true, and explain why in uncertainty_reason.
3. All code MUST be clean Python 3 using standard library modules only (e.g. typing, collections, heapq, bisect, math, functools, itertools, sqlite3). Avoid external third-party packages.
4. In section 8 (code_explanation.code), write self-contained multi-line Python 3 code defining either `class Solution:` or a clearly named top-level function matching `input_output.function_signature`. ALWAYS use real `\n` newlines and 4-space indentation; NEVER collapse compound statements (`class`, `def`, `if`, `for`, `while`) onto one line.
5. In section 11 (testing.python_test_code), write thorough, deterministic multi-line Python tests (using real `\n` newlines, 4-space indentation, `assert` statements, or `unittest`) that directly exercise normal examples, edge cases, and custom/constraint sanity checks against the code in section 8. Assume section 8's code is imported via `from solution import *` OR already in scope; you may include `from solution import *` safely. Never read files, spawn processes, or use network/environment variables.
6. Populate EVERY field of all 13 sections completely and concisely:
   - Section 4 (edge_cases): Address all 9 categories; if a category does not apply (e.g. negative numbers on a string-only problem), explain briefly why it is not applicable instead of leaving it blank.
   - Section 9 (dry_run): Provide concrete step-by-step trace rows tracking iteration, condition checks, variables, and container state.
   - Section 13 (retention): Include independent solve/recode checklist, observations, revisit guide, similar problems (number/title/why similar only), and active-recall flashcards.
"""


def log(msg: str) -> None:
    print(msg, flush=True)


def load_budget_state(conn: psycopg.Connection[Any]) -> BudgetState:
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT spend_limit_usd, free_tier_only, daily_request_limit, rpm_limit
            FROM pipeline_settings WHERE id = 1
            """
        )
        row = cur.fetchone()
        if row:
            db_limit, db_free, db_daily, db_rpm = row
        else:
            db_limit, db_free, db_daily, db_rpm = (Decimal("0"), True, 400, 5)

        env_limit = os.environ.get("SPEND_LIMIT_USD")
        env_free = os.environ.get("FREE_TIER_ONLY")
        env_daily = os.environ.get("GEMINI_DAILY_LIMIT")
        env_rpm = os.environ.get("GEMINI_RPM_LIMIT")

        spend_limit = Decimal(env_limit) if env_limit not in (None, "") else Decimal(str(db_limit))
        free_tier_only = (
            env_free.strip().lower() == "true"
            if env_free not in (None, "")
            else bool(db_free)
        )
        daily_limit = int(env_daily) if env_daily not in (None, "") else int(db_daily)
        rpm_limit = int(env_rpm) if env_rpm not in (None, "") else int(db_rpm)

        cur.execute("SELECT COALESCE(SUM(billed_cost_usd), 0) FROM token_usage_logs")
        total_billed = Decimal(str(cur.fetchone()[0]))

        cur.execute(
            """
            SELECT COUNT(*)::int FROM token_usage_logs
            WHERE created_at >= date_trunc('day', NOW() AT TIME ZONE 'UTC')
            """
        )
        calls_today = int(cur.fetchone()[0])

    return BudgetState(
        spend_limit_usd=spend_limit,
        free_tier_only=free_tier_only,
        daily_request_limit=daily_limit,
        rpm_limit=rpm_limit,
        total_billed_usd=total_billed,
        calls_today=calls_today,
    )


def print_diagnostics(conn: psycopg.Connection[Any]) -> None:
    with conn.cursor() as cur:
        cur.execute("SELECT status, COUNT(*)::int FROM problems GROUP BY status ORDER BY status")
        counts = dict(cur.fetchall())
        log(f"DB problem counts before run: {counts}")
        cur.execute(
            """
            SELECT problem_number, model, http_status, success,
                   REPLACE(LEFT(COALESCE(error_message, ''), 220), E'\n', ' ')
            FROM token_usage_logs
            ORDER BY id DESC
            LIMIT 5
            """
        )
        recent = cur.fetchall()
        if recent:
            log(f"Recent API log rows (latest 5): {recent}")


def recover_stale_locks(conn: psycopg.Connection[Any]) -> int:
    with conn.cursor() as cur:
        cur.execute(
            """
            UPDATE problems
            SET status = 'pending',
                locked_at = NULL,
                attempts = GREATEST(attempts - 1, 0),
                updated_at = NOW()
            WHERE status = 'generating'
              AND locked_at < NOW() - INTERVAL '20 minutes'
            """
        )
        recovered = cur.rowcount or 0
    conn.commit()
    return recovered


def claim_problems(
    conn: psycopg.Connection[Any],
    batch_size: int,
    problem_numbers: list[int] | None,
    retry_failed: bool,
) -> list[dict[str, Any]]:
    with conn.cursor() as cur:
        if problem_numbers:
            cur.execute(
                """
                UPDATE problems
                SET status = 'generating',
                    locked_at = NOW(),
                    attempts = attempts + 1,
                    updated_at = NOW()
                WHERE number = ANY(%s)
                  AND status <> 'tested'
                RETURNING id, number, title, slug, difficulty, topics, is_premium, attempts
                """,
                (problem_numbers,),
            )
        else:
            allowed_statuses = ("pending", "failed") if retry_failed else ("pending",)
            cur.execute(
                """
                WITH target AS (
                    SELECT id
                    FROM problems
                    WHERE status = ANY(%s)
                      AND attempts < 5
                    ORDER BY number ASC
                    LIMIT %s
                    FOR UPDATE SKIP LOCKED
                )
                UPDATE problems p
                SET status = 'generating',
                    locked_at = NOW(),
                    attempts = p.attempts + 1,
                    updated_at = NOW()
                FROM target
                WHERE p.id = target.id
                RETURNING p.id, p.number, p.title, p.slug, p.difficulty, p.topics, p.is_premium, p.attempts
                """,
                (list(allowed_statuses), batch_size),
            )
        rows = cur.fetchall()
    conn.commit()

    claimed = [
        {
            "id": r[0],
            "number": r[1],
            "title": r[2],
            "slug": r[3],
            "difficulty": r[4],
            "topics": r[5] or [],
            "is_premium": bool(r[6]),
            "attempts": int(r[7]),
        }
        for r in rows
    ]
    claimed.sort(key=lambda x: x["number"])
    return claimed


def release_unprocessed(conn: psycopg.Connection[Any], remaining: list[dict[str, Any]]) -> None:
    remaining_ids = [p["id"] for p in remaining]
    if not remaining_ids:
        return
    with conn.cursor() as cur:
        cur.execute(
            """
            UPDATE problems
            SET status = 'pending',
                locked_at = NULL,
                attempts = GREATEST(attempts - 1, 0),
                updated_at = NOW()
            WHERE id = ANY(%s)
            """,
            (remaining_ids,),
        )
    conn.commit()


def build_problem_prompt(problem: dict[str, Any]) -> str:
    topics_str = ", ".join(problem["topics"]) if problem["topics"] else "Algorithms"
    premium_note = "Yes (premium problem)" if problem["is_premium"] else "No"
    return (
        f"Generate a complete, completely original 13-section DSA study guide in Python 3 for:\n"
        f"- Catalog Number: {problem['number']}\n"
        f"- Title: {problem['title']}\n"
        f"- Slug: {problem['slug']}\n"
        f"- Difficulty: {problem['difficulty']}\n"
        f"- Topics: {topics_str}\n"
        f"- Premium Flag: {premium_note}\n\n"
        f"Remember: Do NOT copy LeetCode text or examples, and do NOT guess mechanics from the title "
        f"if you are uncertain — set confidence_level='uncertain' and is_title_guess=true instead."
    )


def log_token_usage(
    conn: psycopg.Connection[Any],
    *,
    run_id: int,
    problem: dict[str, Any],
    model: str,
    prompt_tokens: int,
    completion_tokens: int,
    total_tokens: int,
    estimated_cost: Decimal,
    billed_cost: Decimal,
    free_tier_only: bool,
    http_status: int | None,
    success: bool,
    error_message: str | None,
) -> None:
    with conn.cursor() as cur:
        cur.execute(
            """
            INSERT INTO token_usage_logs (
                run_id, problem_number, problem_slug, provider, model,
                prompt_tokens, completion_tokens, total_tokens,
                estimated_cost_usd, billed_cost_usd, free_tier_mode,
                http_status, success, error_message
            )
            VALUES (%s, %s, %s, 'google-gemini', %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            """,
            (
                run_id,
                problem["number"],
                problem["slug"],
                model,
                prompt_tokens,
                completion_tokens,
                total_tokens,
                estimated_cost,
                billed_cost,
                free_tier_only,
                http_status,
                success,
                error_message[:500] if error_message else None,
            ),
        )
    conn.commit()


def parse_429_info(resp_text: str) -> tuple[bool, float | None, str]:
    """Return (is_daily_exhausted, retry_delay_seconds, concise_summary)."""
    compact = re.sub(r"\s+", " ", resp_text).strip()
    is_daily = "PerDay" in compact or "RPD" in compact or "RequestsPerDay" in compact
    delay: float | None = None
    m = re.search(r'"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"', compact)
    if m:
        delay = float(m.group(1))
    return is_daily, delay, compact[:320]


_LAST_CALL_TS: float = 0.0


def validate_generated_python(validated: GeneratedProblemPayload) -> str | None:
    """Verify both solution and test snippets are syntactically valid Python via ast.parse."""
    for label, src in (
        ("code_explanation.code", validated.sections.code_explanation.code),
        ("testing.python_test_code", validated.sections.testing.python_test_code),
    ):
        try:
            ast.parse(src, filename=label)
        except SyntaxError as exc:
            return f"Python syntax error in {label} line {exc.lineno}: {exc.msg}"
    return None


def call_gemini_with_rotation(
    conn: psycopg.Connection[Any],
    *,
    run_id: int,
    api_key: str,
    available_models: list[str],
    exhausted_models: set[str],
    problem: dict[str, Any],
    response_schema: dict[str, Any],
    budget_state: BudgetState,
) -> tuple[dict[str, Any] | None, str | None, str | None]:
    """Return (validated_payload, model_used, error_message)."""
    global _LAST_CALL_TS
    min_interval = 60.0 / max(1, budget_state.rpm_limit)
    last_error = "No usable Gemini models remaining"

    active_candidates = [m for m in available_models if m not in exhausted_models]
    if not active_candidates:
        return None, None, "BUDGET_OR_CAP_STOP: All free-tier models reached quota limits."

    for attempt_idx in range(min(4, max(2, len(active_candidates) + 1))):
        active_candidates = [m for m in available_models if m not in exhausted_models]
        if not active_candidates:
            return None, None, "BUDGET_OR_CAP_STOP: All free-tier models reached daily/rate quota."

        model = active_candidates[attempt_idx % len(active_candidates)]
        can_call, reason = check_can_make_call(budget_state, model)
        if not can_call:
            return None, model, f"BUDGET_OR_CAP_STOP: {reason}"

        if _LAST_CALL_TS > 0.0:
            wait_needed = (min_interval + random.uniform(0.2, 0.7)) - (
                time.monotonic() - _LAST_CALL_TS
            )
            if wait_needed > 0:
                time.sleep(wait_needed)
        _LAST_CALL_TS = time.monotonic()

        endpoint = (
            f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        )
        gen_config: dict[str, Any] = {
            "temperature": 0.25,
            "maxOutputTokens": 8192,
            "responseMimeType": "application/json",
            "responseSchema": response_schema,
        }
        if model.startswith("gemini-3"):
            gen_config["thinkingConfig"] = {"thinkingLevel": "low"}

        body = {
            "systemInstruction": {"parts": [{"text": SYSTEM_PROMPT}]},
            "contents": [{"role": "user", "parts": [{"text": build_problem_prompt(problem)}]}],
            "generationConfig": gen_config,
        }

        http_status: int | None = None
        t0 = time.perf_counter()
        try:
            resp = requests.post(
                endpoint,
                params={"key": api_key},
                json=body,
                timeout=(15, 110),
            )
            elapsed = time.perf_counter() - t0
            http_status = resp.status_code
            budget_state.calls_today += 1

            if http_status == 200:
                raw_json = resp.json()
                usage = raw_json.get("usageMetadata", {})
                p_tok = int(usage.get("promptTokenCount", 0))
                c_tok = int(usage.get("candidatesTokenCount", 0))
                t_tok = int(usage.get("totalTokenCount", p_tok + c_tok))
                est_cost, billed_cost = calculate_token_costs(
                    model, p_tok, c_tok, budget_state.free_tier_only
                )
                budget_state.total_billed_usd += billed_cost

                cand0 = (raw_json.get("candidates") or [{}])[0]
                parts = cand0.get("content", {}).get("parts", [])
                text_parts = [
                    p.get("text", "")
                    for p in parts
                    if isinstance(p, dict) and not p.get("thought") and p.get("text")
                ]
                text = text_parts[-1] if text_parts else ""
                if not text:
                    raise ValueError(
                        f"Empty model text (finishReason={cand0.get('finishReason')})"
                    )
                parsed = json.loads(text)
                validated = GeneratedProblemPayload.model_validate(parsed)
                if validated.confidence_level == "high" and not validated.is_title_guess:
                    syntax_err = validate_generated_python(validated)
                    if syntax_err:
                        raise ValueError(syntax_err)

                log_token_usage(
                    conn,
                    run_id=run_id,
                    problem=problem,
                    model=model,
                    prompt_tokens=p_tok,
                    completion_tokens=c_tok,
                    total_tokens=t_tok,
                    estimated_cost=est_cost,
                    billed_cost=billed_cost,
                    free_tier_only=budget_state.free_tier_only,
                    http_status=http_status,
                    success=True,
                    error_message=None,
                )
                log(
                    f"  -> OK [{model}] HTTP 200 ({elapsed:.1f}s, {t_tok} tok, conf={validated.confidence_level})"
                )
                return validated.model_dump(), model, None

            if http_status == 429:
                is_daily, retry_delay, compact = parse_429_info(resp.text)
                last_error = f"HTTP 429 [{model}]: {compact}"
                log(f"  -> {last_error}")
                log_token_usage(
                    conn,
                    run_id=run_id,
                    problem=problem,
                    model=model,
                    prompt_tokens=0,
                    completion_tokens=0,
                    total_tokens=0,
                    estimated_cost=Decimal("0"),
                    billed_cost=Decimal("0"),
                    free_tier_only=budget_state.free_tier_only,
                    http_status=http_status,
                    success=False,
                    error_message=last_error,
                )
                if is_daily:
                    log(f"  -> Marking {model} daily-exhausted; rotating to next model.")
                    exhausted_models.add(model)
                    continue
                wait_s = min(retry_delay if retry_delay else (12.0 * (attempt_idx + 1)), 45.0)
                log(f"  -> Rate limited on {model}; sleeping {wait_s:.1f}s / rotating...")
                time.sleep(wait_s)
                continue

            compact_err = re.sub(r"\s+", " ", resp.text).strip()[:320]
            last_error = f"HTTP {http_status} [{model}]: {compact_err}"
            log(f"  -> ERROR {last_error} ({elapsed:.1f}s)")

            if http_status == 400 and "thinkingConfig" in compact_err and "thinkingConfig" in gen_config:
                del gen_config["thinkingConfig"]
                continue

            log_token_usage(
                conn,
                run_id=run_id,
                problem=problem,
                model=model,
                prompt_tokens=0,
                completion_tokens=0,
                total_tokens=0,
                estimated_cost=Decimal("0"),
                billed_cost=Decimal("0"),
                free_tier_only=budget_state.free_tier_only,
                http_status=http_status,
                success=False,
                error_message=last_error,
            )

            if http_status in (400, 404):
                exhausted_models.add(model)
                continue
            if http_status in (500, 502, 503, 504):
                time.sleep(8 * (attempt_idx + 1))
                continue
            break
        except Exception as exc:
            elapsed = time.perf_counter() - t0
            err_detail = re.sub(r"\s+", " ", str(exc)).strip()[:280]
            last_error = f"Exception [{model}] ({type(exc).__name__}): {err_detail}"
            log(f"  -> {last_error} ({elapsed:.1f}s)")
            log_token_usage(
                conn,
                run_id=run_id,
                problem=problem,
                model=model,
                prompt_tokens=0,
                completion_tokens=0,
                total_tokens=0,
                estimated_cost=Decimal("0"),
                billed_cost=Decimal("0"),
                free_tier_only=budget_state.free_tier_only,
                http_status=http_status,
                success=False,
                error_message=last_error,
            )
            time.sleep(5 * (attempt_idx + 1))

    return None, None, last_error


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--batch-size", type=int, default=int(os.environ.get("BATCH_SIZE", "20")))
    parser.add_argument("--problem-numbers", type=str, default="")
    parser.add_argument("--retry-failed", action="store_true")
    parser.add_argument("--skip-catalog-sync", action="store_true")
    parser.add_argument(
        "--max-runtime-seconds",
        type=int,
        default=int(os.environ.get("MAX_RUNTIME_SECONDS", "1140")),
    )
    parser.add_argument("--output", type=str, default="pipeline_artifacts/candidates.json")
    args = parser.parse_args()

    db_url = os.environ.get("DATABASE_URL") or os.environ.get("POSTGRES_URL")
    api_key = os.environ.get("GEMINI_API_KEY")
    if not db_url:
        raise SystemExit("DATABASE_URL must be set")
    if not api_key:
        raise SystemExit("GEMINI_API_KEY must be set")

    job_start = time.monotonic()

    if not args.skip_catalog_sync:
        sync_to_neon(db_url)

    output_path = Path(args.output)
    output_path.parent.mkdir(parents=True, exist_ok=True)

    specific_nums = [
        int(x.strip()) for x in args.problem_numbers.split(",") if x.strip().isdigit()
    ]

    with psycopg.connect(db_url) as conn:
        recovered = recover_stale_locks(conn)
        if recovered:
            log(f"Recovered {recovered} stale generating locks.")

        print_diagnostics(conn)

        budget_state = load_budget_state(conn)
        available_models = discover_gemini_models(
            api_key, os.environ.get("GEMINI_MODEL"), budget_state.free_tier_only
        )
        primary_model = available_models[0] if available_models else "gemini-3.6-flash"
        log(
            f"Model rotation order={available_models[:6]}, free_tier_only={budget_state.free_tier_only}, "
            f"spend_limit=${budget_state.spend_limit_usd}, "
            f"calls_today={budget_state.calls_today}/{budget_state.daily_request_limit}, "
            f"rpm_limit={budget_state.rpm_limit}"
        )

        trigger_type = os.environ.get("GITHUB_EVENT_NAME", "manual")
        gh_run_id = os.environ.get("GITHUB_RUN_ID")

        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO generation_runs (github_run_id, trigger_type, model_used, status, batch_size)
                VALUES (%s, %s, %s, 'running', %s)
                RETURNING id
                """,
                (gh_run_id, trigger_type, primary_model, args.batch_size),
            )
            run_id = int(cur.fetchone()[0])
        conn.commit()

        can_start, reason = check_can_make_call(budget_state, primary_model)
        if not can_start:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    UPDATE generation_runs
                    SET status = 'stopped_budget', notes = %s, finished_at = NOW()
                    WHERE id = %s
                    """,
                    (reason, run_id),
                )
            conn.commit()
            output_path.write_text(
                json.dumps(
                    {
                        "run_id": run_id,
                        "model_used": primary_model,
                        "halted_reason": reason,
                        "candidates": [],
                    },
                    indent=2,
                ),
                encoding="utf-8",
            )
            log(f"Halted before batch: {reason}")
            return

        claimed = claim_problems(
            conn,
            batch_size=args.batch_size,
            problem_numbers=specific_nums or None,
            retry_failed=args.retry_failed,
        )
        log(f"Claimed {len(claimed)} problems for run #{run_id}.")

        response_schema = build_gemini_response_schema()
        candidates: list[dict[str, Any]] = []
        exhausted_models: set[str] = set()
        halted_reason: str | None = None

        for idx, prob in enumerate(claimed, start=1):
            elapsed_total = time.monotonic() - job_start
            if idx > 1 and elapsed_total >= args.max_runtime_seconds:
                halted_reason = (
                    f"Soft runtime limit reached ({int(elapsed_total)}s); "
                    f"handing off {len(candidates)} generated problems cleanly."
                )
                log(halted_reason)
                release_unprocessed(conn, claimed[idx - 1 :])
                break

            log(f"[{idx}/{len(claimed)}] Generating #{prob['number']} {prob['title']}...")
            payload, used_model, err = call_gemini_with_rotation(
                conn,
                run_id=run_id,
                api_key=api_key,
                available_models=available_models,
                exhausted_models=exhausted_models,
                problem=prob,
                response_schema=response_schema,
                budget_state=budget_state,
            )
            if err and err.startswith("BUDGET_OR_CAP_STOP:"):
                halted_reason = err
                release_unprocessed(conn, claimed[idx - 1 :])
                break

            candidates.append(
                {
                    "problem": prob,
                    "model_used": used_model or primary_model,
                    "payload": payload,
                    "generation_error": err,
                }
            )

        output_path.write_text(
            json.dumps(
                {
                    "run_id": run_id,
                    "model_used": primary_model,
                    "halted_reason": halted_reason,
                    "candidates": candidates,
                },
                indent=2,
            ),
            encoding="utf-8",
        )
        log(f"Wrote {len(candidates)} candidate entries to {output_path}.")


if __name__ == "__main__":
    main()
