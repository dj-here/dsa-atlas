"""
Strict Pydantic schema for the 13 required sections and confidence guardrails,
plus Gemini-compatible responseSchema builder (resolves $defs/$ref inline).
"""

from __future__ import annotations

from copy import deepcopy
from typing import Any, Literal, Optional

from pydantic import BaseModel, Field


class ProblemUnderstanding(BaseModel):
    summary: str = Field(min_length=20)
    core_objective: str = Field(min_length=10)
    key_assumptions: list[str] = Field(min_length=1)
    mental_model: str = Field(min_length=10)


class InputParam(BaseModel):
    name: str = Field(min_length=1)
    type: str = Field(min_length=1)
    description: str = Field(min_length=3)


class OutputContract(BaseModel):
    type: str = Field(min_length=1)
    description: str = Field(min_length=3)


class InputOutput(BaseModel):
    function_signature: str = Field(min_length=5)
    inputs: list[InputParam] = Field(min_length=1)
    output: OutputContract
    constraints_summary: list[str] = Field(min_length=1)


class OriginalExample(BaseModel):
    title: str = Field(min_length=2)
    input_display: str = Field(min_length=1)
    output_display: str = Field(min_length=1)
    walkthrough: str = Field(min_length=10)


class EdgeCaseItem(BaseModel):
    case_name: str = Field(min_length=2)
    scenario: str = Field(min_length=5)
    expected_behavior: str = Field(min_length=5)


class DataStructureSection(BaseModel):
    primary: str = Field(min_length=2)
    auxiliary: list[str]
    rationale: str = Field(min_length=10)
    alternatives_considered: str = Field(min_length=5)


class BruteForceApproach(BaseModel):
    idea: str = Field(min_length=10)
    time_complexity: str = Field(min_length=2)
    space_complexity: str = Field(min_length=2)
    limitation: str = Field(min_length=5)


class OptimalApproach(BaseModel):
    idea: str = Field(min_length=10)
    key_insight: str = Field(min_length=10)
    invariant: str = Field(min_length=5)
    time_complexity: str = Field(min_length=2)
    space_complexity: str = Field(min_length=2)


class ApproachesSection(BaseModel):
    primary_pattern: str = Field(min_length=2)
    brute_force: BruteForceApproach
    optimal: OptimalApproach


class LogicAndPseudocode(BaseModel):
    step_by_step: list[str] = Field(min_length=2)
    pseudocode: str = Field(min_length=15)


class LineExplanation(BaseModel):
    lines: str = Field(min_length=1)
    explanation: str = Field(min_length=5)


class CodeExplanationSection(BaseModel):
    language: Literal["python3"] = "python3"
    code: str = Field(min_length=15)
    line_by_line: list[LineExplanation] = Field(min_length=2)


class DryRunStep(BaseModel):
    step: int = Field(ge=1)
    state: str = Field(min_length=2)
    action: str = Field(min_length=3)


class DryRunSection(BaseModel):
    example_used: str = Field(min_length=3)
    steps: list[DryRunStep] = Field(min_length=2)
    final_result: str = Field(min_length=1)


class ComplexitySection(BaseModel):
    time_complexity: str = Field(min_length=2)
    time_derivation: str = Field(min_length=10)
    space_complexity: str = Field(min_length=2)
    space_derivation: str = Field(min_length=10)
    best_average_worst: str = Field(min_length=5)


class TestingSection(BaseModel):
    strategy: str = Field(min_length=10)
    test_cases_summary: list[str] = Field(min_length=2)
    python_test_code: str = Field(min_length=20)


class OptimizationSection(BaseModel):
    bottlenecks_addressed: str = Field(min_length=5)
    space_or_constant_optimizations: list[str] = Field(min_length=1)
    follow_up_variants: list[str] = Field(min_length=1)


class FlashcardQA(BaseModel):
    question: str = Field(min_length=5)
    answer: str = Field(min_length=5)


class RetentionSection(BaseModel):
    one_liner: str = Field(min_length=10)
    recognition_triggers: list[str] = Field(min_length=2)
    common_mistakes: list[str] = Field(min_length=2)
    flashcard_qa: list[FlashcardQA] = Field(min_length=2)


class ProblemSections(BaseModel):
    problem_understanding: ProblemUnderstanding
    input_output: InputOutput
    examples: list[OriginalExample] = Field(min_length=2)
    edge_cases: list[EdgeCaseItem] = Field(min_length=2)
    data_structure: DataStructureSection
    approaches: ApproachesSection
    logic_and_pseudocode: LogicAndPseudocode
    code_explanation: CodeExplanationSection
    dry_run: DryRunSection
    complexity: ComplexitySection
    testing: TestingSection
    optimization: OptimizationSection
    retention: RetentionSection


class GeneratedProblemPayload(BaseModel):
    confidence_level: Literal["high", "uncertain"]
    is_title_guess: bool
    uncertainty_reason: Optional[str] = None
    sections: ProblemSections


def _resolve_node(node: Any, defs: dict[str, Any]) -> Any:
    if isinstance(node, list):
        return [_resolve_node(x, defs) for x in node]
    if not isinstance(node, dict):
        return node

    if "$ref" in node:
        ref_name = node["$ref"].split("/")[-1]
        return _resolve_node(deepcopy(defs[ref_name]), defs)

    if "anyOf" in node:
        non_null = [opt for opt in node["anyOf"] if opt.get("type") != "null"]
        if len(non_null) == 1:
            resolved = _resolve_node(non_null[0], defs)
            if isinstance(resolved, dict):
                resolved["nullable"] = True
            return resolved

    cleaned: dict[str, Any] = {}
    for k, v in node.items():
        if k in {"$defs", "title", "additionalProperties", "default", "minLength", "minItems", "minimum"}:
            continue
        cleaned[k] = _resolve_node(v, defs)
    return cleaned


def build_gemini_response_schema() -> dict[str, Any]:
    """Return an OpenAPI-style JSON schema without $defs/$ref for Gemini responseSchema."""
    raw = GeneratedProblemPayload.model_json_schema()
    defs = raw.get("$defs", {})
    return _resolve_node(raw, defs)
