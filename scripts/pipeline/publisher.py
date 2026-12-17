"""
Job 3 (has DATABASE_URL secret): Validate sandbox results + 13-section completeness +
anti-guessing confidence policy -> publish to Neon as 'tested' or 'needs-review'.
"""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
from typing import Any

import psycopg

from schema import GeneratedProblemPayload


def decide_publish_outcome(
    *,
    payload_dict: dict[str, Any] | None,
    generation_error: str | None,
    sandbox_result: dict[str, Any] | None,
    attempts: int,
) -> tuple[str, str | None]:
    """
    Determine final problem status and review/failure reason.
    Never publishes guessed/uncertain or failing-test content as 'tested'.
    """
    if generation_error or not payload_dict:
        if attempts >= 3:
            return (
                "needs-review",
                f"Generation failed after {attempts} attempts: {generation_error or 'empty payload'}",
            )
        return ("failed", generation_error or "Generation failed")

    try:
        validated = GeneratedProblemPayload.model_validate(payload_dict)
    except Exception as exc:
        return ("needs-review", f"13-section schema validation failed: {exc}")

    if validated.is_title_guess or validated.confidence_level != "high":
        reason = validated.uncertainty_reason or (
            "Model marked problem uncertain / would require guessing from title."
        )
        return ("needs-review", reason)

    if not sandbox_result or not sandbox_result.get("passed"):
        err = (sandbox_result or {}).get("stderr") or "Sandbox tests did not pass"
        return ("needs-review", f"Isolated Python tests failed: {err[:300]}")

    return ("tested", None)


def compute_should_continue(
    *,
    halted_reason: str | None,
    remaining_count: int,
    calls_today: int,
    daily_limit: int,
    attempted_count: int,
) -> bool:
    """Return True if the workflow should immediately dispatch another batch."""
    budget_halted = bool(halted_reason and halted_reason.startswith("BUDGET_OR_CAP_STOP"))
    return (
        (not budget_halted)
        and remaining_count > 0
        and calls_today < daily_limit
        and attempted_count > 0
    )


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--candidates", type=str, default="pipeline_artifacts/candidates.json")
    parser.add_argument("--results", type=str, default="pipeline_artifacts/test_results.json")
    args = parser.parse_args()

    db_url = os.environ.get("DATABASE_URL") or os.environ.get("POSTGRES_URL")
    if not db_url:
        raise SystemExit("DATABASE_URL must be set")

    candidates_path = Path(args.candidates)
    results_path = Path(args.results)

    if not candidates_path.exists():
        print("No candidates artifact found; nothing to publish.")
        return

    cand_data = json.loads(candidates_path.read_text(encoding="utf-8"))
    run_id = cand_data.get("run_id")
    model_used = cand_data.get("model_used", "unknown")
    halted_reason = cand_data.get("halted_reason")

    results_map: dict[str, Any] = {}
    if results_path.exists():
        results_map = json.loads(results_path.read_text(encoding="utf-8")).get("results", {})

    tested_count = 0
    needs_review_count = 0
    failed_count = 0
    attempted_count = 0

    with psycopg.connect(db_url) as conn:
        with conn.cursor() as cur:
            for item in cand_data.get("candidates", []):
                attempted_count += 1
                prob = item["problem"]
                slug = prob["slug"]
                payload = item.get("payload")
                item_model = item.get("model_used") or model_used
                gen_err = item.get("generation_error")
                sbx = results_map.get(slug)

                status, review_reason = decide_publish_outcome(
                    payload_dict=payload,
                    generation_error=gen_err,
                    sandbox_result=sbx,
                    attempts=int(prob.get("attempts", 1)),
                )

                if status == "tested":
                    tested_count += 1
                elif status == "needs-review":
                    needs_review_count += 1
                else:
                    failed_count += 1

                if payload and status in ("tested", "needs-review"):
                    sections = payload["sections"]
                    primary_pattern = sections["approaches"]["primary_pattern"]
                    py_code = sections["code_explanation"]["code"]
                    test_code = sections["testing"]["python_test_code"]
                    confidence = payload.get("confidence_level")
                    is_title_guess = bool(payload.get("is_title_guess", False))

                    cur.execute(
                        """
                        UPDATE problems
                        SET status = %s,
                            review_reason = %s,
                            confidence_level = %s,
                            is_title_guess = %s,
                            primary_pattern = %s,
                            sections_json = %s::jsonb,
                            python_code = %s,
                            test_code = %s,
                            test_summary = %s::jsonb,
                            model_used = %s,
                            locked_at = NULL,
                            generated_at = NOW(),
                            published_at = NOW(),
                            updated_at = NOW()
                        WHERE id = %s
                        """,
                        (
                            status,
                            review_reason,
                            confidence,
                            is_title_guess,
                            primary_pattern,
                            json.dumps(sections),
                            py_code,
                            test_code,
                            json.dumps(sbx) if sbx else None,
                            item_model,
                            prob["id"],
                        ),
                    )
                else:
                    cur.execute(
                        """
                        UPDATE problems
                        SET status = %s,
                            review_reason = %s,
                            model_used = %s,
                            locked_at = NULL,
                            updated_at = NOW()
                        WHERE id = %s
                        """,
                        (
                            status,
                            review_reason[:500] if review_reason else None,
                            item_model,
                            prob["id"],
                        ),
                    )

            if run_id is not None:
                cur.execute(
                    """
                    SELECT
                        COALESCE(SUM(prompt_tokens), 0),
                        COALESCE(SUM(completion_tokens), 0),
                        COALESCE(SUM(total_tokens), 0),
                        COALESCE(SUM(estimated_cost_usd), 0),
                        COALESCE(SUM(billed_cost_usd), 0)
                    FROM token_usage_logs
                    WHERE run_id = %s
                    """,
                    (run_id,),
                )
                p_tok, c_tok, t_tok, est_cost, billed_cost = cur.fetchone()

                budget_halted = bool(
                    halted_reason and halted_reason.startswith("BUDGET_OR_CAP_STOP")
                )
                run_status = "completed"
                if budget_halted:
                    run_status = "stopped_budget"
                elif failed_count > 0 and tested_count == 0 and needs_review_count == 0:
                    run_status = "failed"
                elif failed_count > 0 or halted_reason:
                    run_status = "partial"

                cur.execute(
                    """
                    UPDATE generation_runs
                    SET status = %s,
                        attempted_count = %s,
                        tested_count = %s,
                        needs_review_count = %s,
                        failed_count = %s,
                        prompt_tokens = %s,
                        completion_tokens = %s,
                        total_tokens = %s,
                        estimated_cost_usd = %s,
                        billed_cost_usd = %s,
                        notes = %s,
                        finished_at = NOW()
                    WHERE id = %s
                    """,
                    (
                        run_status,
                        attempted_count,
                        tested_count,
                        needs_review_count,
                        failed_count,
                        int(p_tok),
                        int(c_tok),
                        int(t_tok),
                        est_cost,
                        billed_cost,
                        halted_reason,
                        run_id,
                    ),
                )

            cur.execute(
                "SELECT COUNT(*)::int FROM problems WHERE status IN ('pending', 'failed')"
            )
            remaining_count = int(cur.fetchone()[0])
            cur.execute(
                """
                SELECT COUNT(*)::int FROM token_usage_logs
                WHERE created_at >= date_trunc('day', NOW() AT TIME ZONE 'UTC')
                """
            )
            calls_today = int(cur.fetchone()[0])
            cur.execute("SELECT daily_request_limit FROM pipeline_settings WHERE id = 1")
            row = cur.fetchone()
            db_daily_limit = int(row[0]) if row else 400
            env_daily = os.environ.get("GEMINI_DAILY_LIMIT")
            daily_limit = int(env_daily) if env_daily not in (None, "") else db_daily_limit

        conn.commit()

    should_continue = compute_should_continue(
        halted_reason=halted_reason,
        remaining_count=remaining_count,
        calls_today=calls_today,
        daily_limit=daily_limit,
        attempted_count=attempted_count,
    )

    gh_out = os.environ.get("GITHUB_OUTPUT")
    if gh_out:
        with open(gh_out, "a", encoding="utf-8") as fh:
            fh.write(f"should_continue={'true' if should_continue else 'false'}\n")
            fh.write(f"remaining={remaining_count}\n")
            fh.write(f"calls_today={calls_today}\n")

    print(
        f"Published run #{run_id}: attempted={attempted_count}, "
        f"tested={tested_count}, needs_review={needs_review_count}, failed={failed_count}, "
        f"remaining={remaining_count}, calls_today={calls_today}/{daily_limit}, "
        f"should_continue={should_continue}"
    )


if __name__ == "__main__":
    main()
