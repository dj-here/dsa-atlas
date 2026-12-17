"""
Model selection, rate-limit pacing, free-tier enforcement, and token/cost accounting.
Respects $0 spending limit ("no spending") via FREE_TIER_ONLY=true and SPEND_LIMIT_USD=0.
"""

from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Any

import requests

# Public reference list prices ($ per 1M tokens) for transparent cost estimation.
# When free_tier_only=True, billed_cost_usd is recorded as 0 while estimated_cost_usd
# tracks equivalent list value.
LIST_PRICING_PER_1M: dict[str, tuple[float, float]] = {
    "gemini-3.8-flash": (0.30, 2.50),
    "gemini-3.6-flash": (0.25, 2.00),
    "gemini-3.5-flash-lite": (0.10, 0.40),
    "gemini-3.1-flash-lite": (0.10, 0.40),
    "gemini-2.5-flash": (0.30, 2.50),
    "gemini-2.5-flash-lite": (0.10, 0.40),
}

FREE_TIER_SAFE_PREFIXES = (
    "gemini-3.8-flash",
    "gemini-3.6-flash",
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-2.5-flash",
)

PREFERRED_FREE_ORDER = [
    "gemini-3.8-flash",
    "gemini-3.6-flash",
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-2.5-flash",
]


@dataclass
class BudgetState:
    spend_limit_usd: Decimal
    free_tier_only: bool
    daily_request_limit: int
    rpm_limit: int
    total_billed_usd: Decimal
    calls_today: int


def is_free_tier_model(model: str) -> bool:
    norm = model.replace("models/", "").strip().lower()
    if any(norm.startswith(p) for p in FREE_TIER_SAFE_PREFIXES):
        return True
    return "flash" in norm and "pro" not in norm and "image" not in norm and "veo" not in norm


def calculate_token_costs(
    model: str,
    prompt_tokens: int,
    completion_tokens: int,
    free_tier_only: bool,
) -> tuple[Decimal, Decimal]:
    norm = model.replace("models/", "").strip().lower()
    in_rate, out_rate = (0.30, 2.50)
    for key, rates in LIST_PRICING_PER_1M.items():
        if norm.startswith(key):
            in_rate, out_rate = rates
            break

    estimated = (
        Decimal(prompt_tokens) * Decimal(str(in_rate))
        + Decimal(completion_tokens) * Decimal(str(out_rate))
    ) / Decimal("1000000")
    estimated = estimated.quantize(Decimal("0.000001"))

    billed = Decimal("0.000000") if free_tier_only else estimated
    return estimated, billed


def check_can_make_call(state: BudgetState, model: str) -> tuple[bool, str]:
    if state.calls_today >= state.daily_request_limit:
        return (
            False,
            f"Daily request cap reached ({state.calls_today}/{state.daily_request_limit} UTC requests).",
        )

    if state.free_tier_only:
        if not is_free_tier_model(model):
            return (
                False,
                f"Model '{model}' is blocked when FREE_TIER_ONLY=true to guarantee $0 spending.",
            )
        return True, "ok"

    if state.spend_limit_usd <= Decimal("0"):
        return (
            False,
            "Spending limit is $0.00 and free_tier_only is disabled; halting paid calls.",
        )

    if state.total_billed_usd >= state.spend_limit_usd:
        return (
            False,
            f"Spending limit reached (${state.total_billed_usd} / ${state.spend_limit_usd}).",
        )

    return True, "ok"


def resolve_gemini_model(api_key: str, preferred_model: str | None, free_tier_only: bool) -> str:
    """
    Verify preferred_model against Google Gemini's /v1beta/models list (zero token cost).
    Falls back cleanly if a model name was deprecated or unavailable on the key.
    """
    preferred = (preferred_model or "").replace("models/", "").strip()
    try:
        resp = requests.get(
            "https://generativelanguage.googleapis.com/v1beta/models",
            params={"key": api_key, "pageSize": 100},
            timeout=20,
        )
        if resp.status_code != 200:
            return preferred or "gemini-3.8-flash"

        models_data: list[dict[str, Any]] = resp.json().get("models", [])
        usable = [
            m.get("name", "").replace("models/", "")
            for m in models_data
            if "generateContent" in m.get("supportedGenerationMethods", [])
        ]
        usable_set = set(usable)

        if preferred and preferred in usable_set:
            if not free_tier_only or is_free_tier_model(preferred):
                return preferred

        for candidate in PREFERRED_FREE_ORDER:
            if candidate in usable_set:
                return candidate

        for name in usable:
            if is_free_tier_model(name):
                return name

        if preferred:
            return preferred
        if usable:
            return usable[0]
    except Exception:
        pass

    return preferred or "gemini-3.8-flash"
