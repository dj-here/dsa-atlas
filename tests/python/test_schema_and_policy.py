from generator import validate_generated_python
from publisher import compute_should_continue, decide_publish_outcome
from schema import GEMINI_ALLOWED_SCHEMA_KEYS, GeneratedProblemPayload, build_gemini_response_schema


def _collect_schema_meta_keys(node, found):
    if isinstance(node, dict):
        for k, v in node.items():
            found.add(k)
            if k == "properties" and isinstance(v, dict):
                for prop_schema in v.values():
                    _collect_schema_meta_keys(prop_schema, found)
            else:
                _collect_schema_meta_keys(v, found)
    elif isinstance(node, list):
        for item in node:
            _collect_schema_meta_keys(item, found)


def _valid_payload(confidence="high", title_guess=False):
    return {
        "confidence_level": confidence,
        "is_title_guess": title_guess,
        "uncertainty_reason": None if confidence == "high" else "Ambiguous newer problem",
        "sections": {
            "problem_understanding": {
                "problem_statement_original": "Find the unique integer appearing once while every other number appears twice.",
                "given_information": "Non-empty integer array nums.",
                "what_to_find_or_return": "Return the single unpaired integer.",
                "expected_output": "Scalar integer value occurring once.",
                "input_parameters_summary": "nums is a list of signed integers.",
                "constraints_explained": "Linear scan O(n) with O(1) extra memory is required.",
                "special_conditions": ["Every other number appears exactly twice"],
            },
            "input_output": {
                "function_signature": "def single_number(nums: list[int]) -> int:",
                "input_format": "List of signed integers.",
                "output_format": "Single integer.",
                "inputs": [{"name": "nums", "data_type": "list[int]", "description": "Input integers"}],
                "output_kind": "integer",
                "return_vs_print": "Returns an integer value; does not print.",
            },
            "examples": {
                "worked_examples": [
                    {
                        "title": "Basic pair cancellation",
                        "input_display": "[9, 2, 9]",
                        "output_display": "2",
                        "manual_verification": "9 ^ 9 = 0, then 0 ^ 2 = 2.",
                        "special_case_covered": "Unordered duplicate pair.",
                    },
                    {
                        "title": "Single item",
                        "input_display": "[7]",
                        "output_display": "7",
                        "manual_verification": "Single value survives XOR.",
                        "special_case_covered": "Minimal length 1 array.",
                    },
                ],
                "self_check_example_prompt": "Trace [4, -1, 4] manually.",
                "self_check_example_answer": "Returns -1 because 4 ^ 4 = 0.",
            },
            "edge_cases": {
                "empty_input": "Not allowed by constraints; loop returns 0.",
                "single_element": "Returns that single element.",
                "duplicate_elements": "Every duplicate occurs twice and cancels out.",
                "negative_numbers": "Two's complement XOR handles negative ints cleanly.",
                "zero_values": "Zero as unique item survives because x ^ 0 == x.",
                "already_sorted_input": "Order does not matter for XOR.",
                "reverse_sorted_input": "Order does not matter for XOR.",
                "min_max_constraints": "Works across arbitrary Python signed ints.",
                "no_valid_answer_case": "Guaranteed one unique item by problem contract.",
                "extra_edge_cases": ["Unique item placed at the very end."],
            },
            "data_structure": {
                "required_structures": ["Array"],
                "primary": "Integer accumulator",
                "auxiliary": ["None"],
                "why_required": "Only constant scalar storage is needed.",
                "alternative_structures": "HashSet or HashMap can count occurrences in O(n) space.",
                "advantages": "O(1) memory footprint with single pass.",
            },
            "approaches": {
                "primary_pattern": "Bit Manipulation",
                "possible_approaches": ["Hash Map Frequency Count", "Sorting", "Bitwise XOR"],
                "brute_force": {
                    "idea": "Count frequencies in a hash map.",
                    "time_complexity": "O(n)",
                    "space_complexity": "O(n)",
                    "why_less_efficient": "Uses linear extra memory.",
                },
                "optimal": {
                    "algorithm_name": "Bitwise XOR Accumulation",
                    "idea": "Fold XOR across all numbers.",
                    "why_it_works": "Pairs cancel via x ^ x = 0 leaving the unique value.",
                    "key_insight": "x ^ x == 0 and x ^ 0 == x.",
                    "invariant": "Accumulator equals XOR of processed prefix.",
                    "time_complexity": "O(n)",
                    "space_complexity": "O(1)",
                },
            },
            "logic_and_pseudocode": {
                "smaller_steps": ["Initialize ans = 0", "XOR ans with each element and return ans"],
                "conditions_required": ["No inner branching needed inside loop"],
                "loops_required": ["Single iteration over every element x in nums"],
                "variable_updates": "ans = ans ^ x on every step",
                "termination_condition": "Loop ends after the last array element",
                "pseudocode": "ans = 0\nfor x in nums:\n  ans ^= x\nreturn ans",
            },
            "code_explanation": {
                "language": "python3",
                "code": "def single_number(nums: list[int]) -> int:\n    ans = 0\n    for x in nums:\n        ans ^= x\n    return ans",
                "parameters_and_return_type": "Receives nums: list[int], returns int.",
                "variables_explained": [
                    {"name": "ans", "purpose": "Running XOR accumulator"},
                    {"name": "x", "purpose": "Current integer in iteration"},
                ],
                "conditions_and_loops_explained": [
                    "For-each loop visits every element in order and updates ans via XOR."
                ],
                "builtin_methods_used": [],
                "line_by_line": [
                    {"lines": "Line 2", "explanation": "Start accumulator at identity 0."},
                    {"lines": "Lines 3-4", "explanation": "Cancel matching bits in one pass."},
                ],
            },
            "dry_run": {
                "example_used": "[9, 2, 9]",
                "steps": [
                    {
                        "step": 1,
                        "iteration_or_loop": "x=9",
                        "condition_checks": "none",
                        "variable_state": "ans=9",
                        "container_modifications": "none",
                        "action": "0 ^ 9 = 9",
                    },
                    {
                        "step": 2,
                        "iteration_or_loop": "x=2",
                        "condition_checks": "none",
                        "variable_state": "ans=11",
                        "container_modifications": "none",
                        "action": "9 ^ 2 = 11",
                    },
                    {
                        "step": 3,
                        "iteration_or_loop": "x=9",
                        "condition_checks": "none",
                        "variable_state": "ans=2",
                        "container_modifications": "none",
                        "action": "11 ^ 9 = 2",
                    },
                ],
                "how_output_is_generated": "Returns final ans value 2.",
                "final_result": "2",
            },
            "complexity": {
                "time_complexity_meaning": "Measures how runtime scales with input size n.",
                "time_complexity": "O(n)",
                "loops_and_recursion_breakdown": "One single loop over n integers.",
                "time_derivation": "Single pass doing one constant-time XOR per item.",
                "space_complexity": "O(1)",
                "auxiliary_structures_used": "Single integer variable ans.",
                "space_derivation": "Only one integer accumulator is allocated.",
                "why_optimized_is_better": "Avoids O(n) hash map or O(n log n) sort.",
                "best_average_worst": "O(n) time, O(1) space in all cases.",
            },
            "testing": {
                "strategy": "Verify positive, negative, zero, and single-element arrays.",
                "example_tests_summary": ["[9, 2, 9] -> 2"],
                "edge_case_tests_summary": ["[-3, -3, -8] -> -8"],
                "custom_and_constraint_checks": ["Large positive/negative pairs"],
                "expected_vs_actual_verification": "Assert exact equality against expected single value.",
                "python_test_code": "assert single_number([9, 2, 9]) == 2\nassert single_number([-3, -3, -8]) == -8",
            },
            "optimization": {
                "can_be_optimized_further": "Optimal O(n) time and O(1) space already achieved.",
                "reducing_unnecessary_iterations": "Single pass without preprocessing.",
                "avoiding_extra_space": "Eliminated hash table via bitwise cancellation.",
                "brute_vs_optimal_comparison": "Same O(n) time as hash map, strictly less space.",
                "time_space_tradeoffs": "No tradeoff needed; XOR improves space without sacrificing speed.",
                "reusable_patterns": ["XOR cancellation for parity/duplicate elimination"],
                "follow_up_variants": ["Single Number II where elements appear three times."],
            },
            "retention": {
                "one_liner": "XOR is associative and self-inverse, leaving only the unpaired value.",
                "solve_without_looking_checklist": [
                    "Recode from memory in under 2 minutes.",
                    "Explain why XOR works regardless of array order.",
                ],
                "pattern_identified": "Bit Manipulation",
                "important_observations": [
                    "XOR identity is 0 and self-inverse property cancels pairs.",
                    "Works equally for negative integers in Python.",
                ],
                "revisit_guide": "Revisit in 3 days alongside Single Number II and III.",
                "similar_problems": [
                    {
                        "number": 268,
                        "title": "Missing Number",
                        "why_similar": "Uses XOR cancellation across indices and values.",
                    }
                ],
                "flashcard_qa": [
                    {"question": "What is x ^ x?", "answer": "Zero (0), because matching bits cancel out."},
                    {"question": "Does order affect XOR?", "answer": "No, XOR is commutative and associative."},
                ],
            },
        },
    }


def test_gemini_schema_only_uses_supported_keywords():
    schema = build_gemini_response_schema()
    found = set()
    _collect_schema_meta_keys(schema, found)
    disallowed = found - GEMINI_ALLOWED_SCHEMA_KEYS
    assert not disallowed, f"Unsupported Gemini schema keys found: {disallowed}"


def test_publisher_marks_uncertain_or_failed_tests_as_needs_review():
    uncertain = _valid_payload(confidence="uncertain", title_guess=True)
    status, reason = decide_publish_outcome(
        payload_dict=uncertain,
        generation_error=None,
        sandbox_result={"passed": True, "passed_count": 2, "failed_count": 0},
        attempts=1,
    )
    assert status == "needs-review"
    assert "Ambiguous" in reason

    high = _valid_payload(confidence="high", title_guess=False)
    status_fail, reason_fail = decide_publish_outcome(
        payload_dict=high,
        generation_error=None,
        sandbox_result={"passed": False, "passed_count": 0, "failed_count": 1, "stderr": "AssertionError"},
        attempts=1,
    )
    assert status_fail == "needs-review"
    assert "AssertionError" in reason_fail

    status_ok, reason_ok = decide_publish_outcome(
        payload_dict=high,
        generation_error=None,
        sandbox_result={"passed": True, "passed_count": 2, "failed_count": 0},
        attempts=1,
    )
    assert status_ok == "tested"
    assert reason_ok is None


def test_generator_rejects_single_line_broken_python_syntax():
    bad = _valid_payload(confidence="high", title_guess=False)
    bad["sections"]["code_explanation"]["code"] = (
        "class Solution: def strStr(self, a: str, b: str) -> int: return 0"
    )
    model_obj = GeneratedProblemPayload.model_validate(bad)
    err = validate_generated_python(model_obj)
    assert err is not None
    assert "Python syntax error" in err

    good = GeneratedProblemPayload.model_validate(_valid_payload(confidence="high", title_guess=False))
    assert validate_generated_python(good) is None


def test_publisher_continuation_respects_budget_and_runtime_handoff():
    assert (
        compute_should_continue(
            halted_reason="Soft runtime limit reached (1500s); handing off.",
            remaining_count=100,
            calls_today=200,
            daily_limit=1200,
            attempted_count=20,
        )
        is True
    )
    assert (
        compute_should_continue(
            halted_reason="BUDGET_OR_CAP_STOP: Daily request cap reached",
            remaining_count=100,
            calls_today=1200,
            daily_limit=1200,
            attempted_count=20,
        )
        is False
    )
