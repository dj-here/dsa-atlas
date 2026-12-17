"""
Strict Pydantic schema covering all 13 sections and every requested sub-point,
plus Gemini-compatible responseSchema sanitizer (resolves $defs/$ref and const -> enum).
"""

from __future__ import annotations

from copy import deepcopy
from typing import Any, Literal, Optional

from pydantic import BaseModel, Field

GEMINI_ALLOWED_SCHEMA_KEYS = {
    "type",
    "format",
    "description",
    "nullable",
    "enum",
    "properties",
    "required",
    "items",
}


class ProblemUnderstanding(BaseModel):
    problem_statement_original: str = Field(min_length=20)
    given_information: str = Field(min_length=10)
    what_to_find_or_return: str = Field(min_length=10)
    expected_output: str = Field(min_length=10)
    input_parameters_summary: str = Field(min_length=10)
    constraints_explained: str = Field(min_length=10)
    special_conditions: list[str] = Field(min_length=1)


class InputParam(BaseModel):
    name: str = Field(min_length=1)
    data_type: str = Field(min_length=1)
    description: str = Field(min_length=3)


class InputOutput(BaseModel):
    function_signature: str = Field(min_length=5)
    input_format: str = Field(min_length=5)
    output_format: str = Field(min_length=5)
    inputs: list[InputParam] = Field(min_length=1)
    output_kind: str = Field(min_length=2)
    return_vs_print: str = Field(min_length=5)


class WorkedExample(BaseModel):
    title: str = Field(min_length=2)
    input_display: str = Field(min_length=1)
    output_display: str = Field(min_length=1)
    manual_verification: str = Field(min_length=10)
    special_case_covered: str = Field(min_length=5)


class ExamplesSection(BaseModel):
    worked_examples: list[WorkedExample] = Field(min_length=2)
    self_check_example_prompt: str = Field(min_length=10)
    self_check_example_answer: str = Field(min_length=5)


class EdgeCasesSection(BaseModel):
    empty_input: str = Field(min_length=4)
    single_element: str = Field(min_length=4)
    duplicate_elements: str = Field(min_length=4)
    negative_numbers: str = Field(min_length=4)
    zero_values: str = Field(min_length=4)
    already_sorted_input: str = Field(min_length=4)
    reverse_sorted_input: str = Field(min_length=4)
    min_max_constraints: str = Field(min_length=4)
    no_valid_answer_case: str = Field(min_length=4)
    extra_edge_cases: list[str]


class DataStructureSection(BaseModel):
    required_structures: list[str] = Field(min_length=1)
    primary: str = Field(min_length=2)
    auxiliary: list[str]
    why_required: str = Field(min_length=10)
    alternative_structures: str = Field(min_length=10)
    advantages: str = Field(min_length=10)


class BruteForceApproach(BaseModel):
    idea: str = Field(min_length=10)
    time_complexity: str = Field(min_length=2)
    space_complexity: str = Field(min_length=2)
    why_less_efficient: str = Field(min_length=5)


class OptimalApproach(BaseModel):
    algorithm_name: str = Field(min_length=2)
    idea: str = Field(min_length=10)
    why_it_works: str = Field(min_length=10)
    key_insight: str = Field(min_length=10)
    invariant: str = Field(min_length=5)
    time_complexity: str = Field(min_length=2)
    space_complexity: str = Field(min_length=2)


class ApproachesSection(BaseModel):
    primary_pattern: str = Field(min_length=2)
    possible_approaches: list[str] = Field(min_length=1)
    brute_force: BruteForceApproach
    optimal: OptimalApproach


class LogicAndPseudocode(BaseModel):
    smaller_steps: list[str] = Field(min_length=2)
    conditions_required: list[str] = Field(min_length=1)
    loops_required: list[str] = Field(min_length=1)
    variable_updates: str = Field(min_length=5)
    termination_condition: str = Field(min_length=5)
    pseudocode: str = Field(min_length=15)


class VariableExplanation(BaseModel):
    name: str = Field(min_length=1)
    purpose: str = Field(min_length=4)


class BuiltinMethodExplanation(BaseModel):
    method: str = Field(min_length=1)
    purpose: str = Field(min_length=4)


class LineExplanation(BaseModel):
    lines: str = Field(min_length=1)
    explanation: str = Field(min_length=5)


class CodeExplanationSection(BaseModel):
    language: Literal["python3"] = "python3"
    code: str = Field(min_length=15)
    parameters_and_return_type: str = Field(min_length=5)
    variables_explained: list[VariableExplanation] = Field(min_length=1)
    conditions_and_loops_explained: list[str] = Field(min_length=1)
    builtin_methods_used: list[BuiltinMethodExplanation]
    line_by_line: list[LineExplanation] = Field(min_length=2)


class DryRunStep(BaseModel):
    step: int = Field(ge=1)
    iteration_or_loop: str = Field(min_length=2)
    condition_checks: str = Field(min_length=2)
    variable_state: str = Field(min_length=2)
    container_modifications: str = Field(min_length=2)
    action: str = Field(min_length=3)


class DryRunSection(BaseModel):
    example_used: str = Field(min_length=3)
    steps: list[DryRunStep] = Field(min_length=2)
    how_output_is_generated: str = Field(min_length=5)
    final_result: str = Field(min_length=1)


class ComplexitySection(BaseModel):
    time_complexity_meaning: str = Field(min_length=5)
    time_complexity: str = Field(min_length=2)
    loops_and_recursion_breakdown: str = Field(min_length=5)
    time_derivation: str = Field(min_length=10)
    space_complexity: str = Field(min_length=2)
    auxiliary_structures_used: str = Field(min_length=4)
    space_derivation: str = Field(min_length=10)
    why_optimized_is_better: str = Field(min_length=5)
    best_average_worst: str = Field(min_length=5)


class TestingSection(BaseModel):
    strategy: str = Field(min_length=10)
    example_tests_summary: list[str] = Field(min_length=1)
    edge_case_tests_summary: list[str] = Field(min_length=1)
    custom_and_constraint_checks: list[str] = Field(min_length=1)
    expected_vs_actual_verification: str = Field(min_length=5)
    python_test_code: str = Field(min_length=20)


class OptimizationSection(BaseModel):
    can_be_optimized_further: str = Field(min_length=5)
    reducing_unnecessary_iterations: str = Field(min_length=5)
    avoiding_extra_space: str = Field(min_length=5)
    brute_vs_optimal_comparison: str = Field(min_length=5)
    time_space_tradeoffs: str = Field(min_length=5)
    reusable_patterns: list[str] = Field(min_length=1)
    follow_up_variants: list[str] = Field(min_length=1)


class SimilarProblem(BaseModel):
    number: Optional[int] = None
    title: str = Field(min_length=2)
    why_similar: str = Field(min_length=5)


class FlashcardQA(BaseModel):
    question: str = Field(min_length=5)
    answer: str = Field(min_length=5)


class RetentionSection(BaseModel):
    one_liner: str = Field(min_length=10)
    solve_without_looking_checklist: list[str] = Field(min_length=2)
    pattern_identified: str = Field(min_length=3)
    important_observations: list[str] = Field(min_length=2)
    revisit_guide: str = Field(min_length=10)
    similar_problems: list[SimilarProblem]
    flashcard_qa: list[FlashcardQA] = Field(min_length=2)


class ProblemSections(BaseModel):
    problem_understanding: ProblemUnderstanding
    input_output: InputOutput
    examples: ExamplesSection
    edge_cases: EdgeCasesSection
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
    if "const" in node:
        const_val = node["const"]
        cleaned["type"] = node.get("type", "string")
        cleaned["enum"] = [const_val]

    for k, v in node.items():
        if k == "properties" and isinstance(v, dict):
            cleaned["properties"] = {
                prop_name: _resolve_node(prop_schema, defs)
                for prop_name, prop_schema in v.items()
            }
        elif k in GEMINI_ALLOWED_SCHEMA_KEYS:
            cleaned[k] = _resolve_node(v, defs)

    return cleaned


def build_gemini_response_schema() -> dict[str, Any]:
    """Return an OpenAPI-style JSON schema containing only Gemini-supported keywords."""
    raw = GeneratedProblemPayload.model_json_schema()
    defs = raw.get("$defs", {})
    return _resolve_node(raw, defs)
