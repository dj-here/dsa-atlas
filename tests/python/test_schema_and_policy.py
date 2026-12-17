from publisher import decide_publish_outcome
from schema import build_gemini_response_schema


def _collect_keys(obj, keys_found):
    if isinstance(obj, dict):
        for k, v in obj.items():
            keys_found.add(k)
            _collect_keys(v, keys_found)
    elif isinstance(obj, list):
        for item in obj:
            _collect_keys(item, keys_found)


def _valid_payload(confidence="high", title_guess=False):
    return {
        "confidence_level": confidence,
        "is_title_guess": title_guess,
        "uncertainty_reason": None if confidence == "high" else "Ambiguous newer problem",
        "sections": {
            "problem_understanding": {
                "summary": "Find the single number appearing once when every other value appears twice.",
                "core_objective": "Return the unique element in linear time.",
                "key_assumptions": ["Non-empty integer array", "All duplicates appear twice"],
                "mental_model": "XOR cancels identical pairs down to zero.",
            },
            "input_output": {
                "function_signature": "def single_number(nums: list[int]) -> int:",
                "inputs": [{"name": "nums", "type": "list[int]", "description": "Input integers"}],
                "output": {"type": "int", "description": "Unique integer"},
                "constraints_summary": ["1 <= len(nums) <= 30000"],
            },
            "examples": [
                {
                    "title": "Basic pair cancellation",
                    "input_display": "[9, 2, 9]",
                    "output_display": "2",
                    "walkthrough": "9 ^ 9 = 0, then 0 ^ 2 = 2.",
                },
                {
                    "title": "Single item",
                    "input_display": "[7]",
                    "output_display": "7",
                    "walkthrough": "Single value survives XOR.",
                },
            ],
            "edge_cases": [
                {
                    "case_name": "Negative integers",
                    "scenario": "[-3, -3, -8]",
                    "expected_behavior": "Two's complement bitwise XOR cancels -3 cleanly.",
                },
                {
                    "case_name": "Zero as unique value",
                    "scenario": "[4, 0, 4]",
                    "expected_behavior": "Returns 0.",
                },
            ],
            "data_structure": {
                "primary": "Integer accumulator",
                "auxiliary": ["None"],
                "rationale": "Only constant register storage is required.",
                "alternatives_considered": "Hash set requires O(n) extra memory.",
            },
            "approaches": {
                "primary_pattern": "Bit Manipulation",
                "brute_force": {
                    "idea": "Count frequencies in a hash map.",
                    "time_complexity": "O(n)",
                    "space_complexity": "O(n)",
                    "limitation": "Uses linear extra space.",
                },
                "optimal": {
                    "idea": "Fold XOR across all numbers.",
                    "key_insight": "x ^ x == 0 and x ^ 0 == x.",
                    "invariant": "Accumulator equals XOR of processed prefix.",
                    "time_complexity": "O(n)",
                    "space_complexity": "O(1)",
                },
            },
            "logic_and_pseudocode": {
                "step_by_step": ["Initialize ans = 0", "XOR ans with each element and return ans"],
                "pseudocode": "ans = 0\nfor x in nums:\n  ans ^= x\nreturn ans",
            },
            "code_explanation": {
                "language": "python3",
                "code": "def single_number(nums: list[int]) -> int:\n    ans = 0\n    for x in nums:\n        ans ^= x\n    return ans",
                "line_by_line": [
                    {"lines": "Line 2", "explanation": "Start accumulator at identity 0."},
                    {"lines": "Lines 3-4", "explanation": "Cancel matching bits in one pass."},
                ],
            },
            "dry_run": {
                "example_used": "[9, 2, 9]",
                "steps": [
                    {"step": 1, "state": "ans=9", "action": "0 ^ 9 = 9"},
                    {"step": 2, "state": "ans=11", "action": "9 ^ 2 = 11"},
                    {"step": 3, "state": "ans=2", "action": "11 ^ 9 = 2"},
                ],
                "final_result": "2",
            },
            "complexity": {
                "time_complexity": "O(n)",
                "time_derivation": "Single pass doing one constant-time XOR per item.",
                "space_complexity": "O(1)",
                "space_derivation": "Only one integer accumulator is allocated.",
                "best_average_worst": "O(n) time, O(1) space in all cases.",
            },
            "testing": {
                "strategy": "Verify positive, negative, zero, and single-element arrays.",
                "test_cases_summary": ["Single element", "Negative numbers"],
                "python_test_code": "assert single_number([9, 2, 9]) == 2\nassert single_number([-3, -3, -8]) == -8",
            },
            "optimization": {
                "bottlenecks_addressed": "Removed O(n) hash map allocation.",
                "space_or_constant_optimizations": ["Uses scalar XOR register only."],
                "follow_up_variants": ["Single Number II where elements appear three times."],
            },
            "retention": {
                "one_liner": "XOR is associative and self-inverse, leaving only the unpaired value.",
                "recognition_triggers": ["Exactly one unpaired item", "O(1) space required"],
                "common_mistakes": [
                    "Using subtraction instead of XOR",
                    "Returning early before scanning all elements",
                ],
                "flashcard_qa": [
                    {"question": "What is x ^ x?", "answer": "Zero (0), because matching bits cancel out."},
                    {"question": "Does order affect XOR?", "answer": "No, XOR is commutative and associative."},
                ],
            },
        },
    }


def test_gemini_schema_has_no_refs_or_defs():
    schema = build_gemini_response_schema()
    keys = set()
    _collect_keys(schema, keys)
    assert "$defs" not in keys
    assert "$ref" not in keys
    assert "additionalProperties" not in keys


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
