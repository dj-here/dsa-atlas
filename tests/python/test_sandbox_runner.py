from sandbox_runner import run_single_candidate


def test_sandbox_passes_valid_solution_and_tests():
    py_code = """
class Solution:
    def add_pair(self, a: int, b: int) -> int:
        return a + b
"""
    test_code = """
assert Solution().add_pair(2, 3) == 5
assert Solution().add_pair(-1, 1) == 0
"""
    res = run_single_candidate(py_code, test_code)
    assert res["passed"] is True
    assert res["passed_count"] >= 2
    assert res["failed_count"] == 0


def test_sandbox_catches_failing_assertion():
    py_code = """
def wrong(x: int) -> int:
    return x + 1
"""
    test_code = """
assert wrong(2) == 2
"""
    res = run_single_candidate(py_code, test_code)
    assert res["passed"] is False
    assert res["failed_count"] >= 1


def test_sandbox_blocks_network_and_subprocess_imports():
    py_code = """
import socket
def bad():
    return socket.gethostname()
"""
    test_code = "assert bad() is not None"
    res = run_single_candidate(py_code, test_code)
    assert res["passed"] is False
    assert res["error_type"] == "PolicyOrSyntaxError"
