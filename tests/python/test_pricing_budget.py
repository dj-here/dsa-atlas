from decimal import Decimal
from pricing import BudgetState, calculate_token_costs, check_can_make_call


def test_free_tier_mode_records_zero_billed_and_blocks_pro_models():
    est, billed = calculate_token_costs("gemini-3.1-flash-lite", 2000, 3000, free_tier_only=True)
    assert est > Decimal("0")
    assert billed == Decimal("0.000000")

    state = BudgetState(
        spend_limit_usd=Decimal("0"),
        free_tier_only=True,
        daily_request_limit=400,
        rpm_limit=8,
        total_billed_usd=Decimal("0"),
        calls_today=10,
    )
    ok_flash, _ = check_can_make_call(state, "gemini-3.1-flash-lite")
    assert ok_flash is True

    ok_pro, reason = check_can_make_call(state, "gemini-4-pro")
    assert ok_pro is False
    assert "FREE_TIER_ONLY" in reason

    ok_tts, _ = check_can_make_call(state, "gemini-2.5-flash-preview-tts")
    assert ok_tts is False


def test_paid_spend_limit_enforced_strictly():
    state = BudgetState(
        spend_limit_usd=Decimal("5.00"),
        free_tier_only=False,
        daily_request_limit=400,
        rpm_limit=8,
        total_billed_usd=Decimal("5.00"),
        calls_today=12,
    )
    ok, reason = check_can_make_call(state, "gemini-3.8-flash")
    assert ok is False
    assert "Spending limit reached" in reason


def test_daily_request_cap_enforced():
    state = BudgetState(
        spend_limit_usd=Decimal("0"),
        free_tier_only=True,
        daily_request_limit=400,
        rpm_limit=8,
        total_billed_usd=Decimal("0"),
        calls_today=400,
    )
    ok, reason = check_can_make_call(state, "gemini-3.8-flash")
    assert ok is False
    assert "Daily request cap" in reason
