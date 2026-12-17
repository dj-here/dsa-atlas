"""
Job 2 (NO secrets, NO network access): Isolated Python code & test validator.
Intended to run inside:
  docker run --rm --network=none --read-only --tmpfs /tmp:rw,size=64m ...
"""

from __future__ import annotations

import argparse
import ast
import json
import os
import subprocess
import sys
import tempfile
import textwrap
import time
from pathlib import Path
from typing import Any

FORBIDDEN_MODULES = {
    "subprocess",
    "socket",
    "urllib",
    "http",
    "requests",
    "ftplib",
    "poplib",
    "imaplib",
    "smtplib",
    "telnetlib",
    "ssl",
    "ctypes",
    "multiprocessing",
    "shutil",
    "pathlib",
    "pty",
    "fcntl",
    "resource",
}

FORBIDDEN_CALLS = {
    "eval",
    "exec",
    "compile",
    "__import__",
    "open",
    "input",
    "breakpoint",
}

FORBIDDEN_ATTR_CALLS = {
    ("os", "system"),
    ("os", "popen"),
    ("os", "spawnl"),
    ("os", "spawnv"),
    ("os", "execl"),
    ("os", "execv"),
    ("os", "fork"),
    ("os", "remove"),
    ("os", "unlink"),
    ("os", "rmdir"),
}


def audit_python_ast(source: str, label: str) -> str | None:
    """Return an error string if AST parsing fails or forbidden primitives appear."""
    try:
        tree = ast.parse(source, filename=label)
    except SyntaxError as exc:
        return f"SyntaxError in {label} line {exc.lineno}: {exc.msg}"

    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                root_mod = alias.name.split(".")[0]
                if root_mod in FORBIDDEN_MODULES:
                    return f"Forbidden import '{alias.name}' in {label}"
        elif isinstance(node, ast.ImportFrom):
            if node.module:
                root_mod = node.module.split(".")[0]
                if root_mod in FORBIDDEN_MODULES:
                    return f"Forbidden import from '{node.module}' in {label}"
        elif isinstance(node, ast.Call):
            if isinstance(node.func, ast.Name) and node.func.id in FORBIDDEN_CALLS:
                return f"Forbidden builtin call '{node.func.id}()' in {label}"
            if isinstance(node.func, ast.Attribute) and isinstance(node.func.value, ast.Name):
                pair = (node.func.value.id, node.func.attr)
                if pair in FORBIDDEN_ATTR_CALLS:
                    return f"Forbidden call '{pair[0]}.{pair[1]}()' in {label}"
    return None


def count_assertions(source: str) -> int:
    try:
        tree = ast.parse(source)
    except SyntaxError:
        return 0
    return sum(1 for node in ast.walk(tree) if isinstance(node, ast.Assert))


HARNESS_TEMPLATE = textwrap.dedent(
    """
    import importlib.util
    import io
    import json
    import sys
    import types
    import unittest

    import solution  # noqa: F401

    # Build a test module namespace pre-populated with public symbols from solution.py
    test_mod = types.ModuleType("generated_tests")
    for k, v in vars(solution).items():
        if not k.startswith("__"):
            setattr(test_mod, k, v)
    sys.modules["generated_tests"] = test_mod

    with open("test_suite.py", "r", encoding="utf-8") as f:
        code = f.read()

    # Neutralize unittest.main(...) calls inside exec while still allowing __main__ assert blocks
    unittest.main = lambda *args, **kwargs: None  # type: ignore[assignment]
    test_mod.__name__ = "__main__"
    exec(compile(code, "test_suite.py", "exec"), test_mod.__dict__)

    passed_count = 0
    failed_count = 0
    errors = []

    # 1) Run any unittest.TestCase subclasses
    suite = unittest.defaultTestLoader.loadTestsFromModule(test_mod)
    if suite.countTestCases() > 0:
        buf = io.StringIO()
        result = unittest.TextTestRunner(stream=buf, verbosity=1).run(suite)
        total = result.testsRun
        bad = len(result.failures) + len(result.errors)
        passed_count += max(0, total - bad)
        failed_count += bad
        for _, tb in result.failures + result.errors:
            errors.append(tb.strip())

    # 2) Run any standalone test_* functions
    for name, obj in list(vars(test_mod).items()):
        if name.startswith("test_") and callable(obj):
            try:
                obj()
                passed_count += 1
            except Exception as exc:
                failed_count += 1
                errors.append(f"{name}: {type(exc).__name__}: {exc}")

    # 3) Run run_tests() if defined and no unittest/test_* functions were counted yet
    if passed_count == 0 and failed_count == 0 and "run_tests" in vars(test_mod) and callable(vars(test_mod)["run_tests"]):
        try:
            vars(test_mod)["run_tests"]()
            passed_count += 1
        except Exception as exc:
            failed_count += 1
            errors.append(f"run_tests: {type(exc).__name__}: {exc}")

    # 4) Count inline top-level assertions if no unittest/test_* functions were used
    inline_asserts = int(sys.argv[1]) if len(sys.argv) > 1 else 0
    if passed_count == 0 and failed_count == 0:
        if inline_asserts > 0:
            passed_count = inline_asserts
        else:
            failed_count = 1
            errors.append("No assertions or test functions found in test suite.")

    print("__SANDBOX_RESULT__" + json.dumps({
        "passed": failed_count == 0 and passed_count > 0,
        "passed_count": passed_count,
        "failed_count": failed_count,
        "errors": errors,
    }))
    if failed_count > 0 or passed_count == 0:
        sys.exit(1)
    """
).strip()


def run_single_candidate(
    python_code: str,
    test_code: str,
    timeout_seconds: int = 6,
) -> dict[str, Any]:
    start = time.perf_counter()

    for label, src in (("solution.py", python_code), ("test_suite.py", test_code)):
        err = audit_python_ast(src, label)
        if err:
            return {
                "passed": False,
                "passed_count": 0,
                "failed_count": 1,
                "duration_ms": int((time.perf_counter() - start) * 1000),
                "stdout": "",
                "stderr": err,
                "error_type": "PolicyOrSyntaxError",
            }

    inline_asserts = count_assertions(test_code)

    with tempfile.TemporaryDirectory(prefix="dsa_sbx_") as tmpdir:
        tmp_path = Path(tmpdir)
        (tmp_path / "solution.py").write_text(python_code, encoding="utf-8")
        (tmp_path / "test_suite.py").write_text(test_code, encoding="utf-8")
        (tmp_path / "harness.py").write_text(HARNESS_TEMPLATE, encoding="utf-8")

        clean_env = {
            "PATH": os.environ.get("PATH", "/usr/local/bin:/usr/bin:/bin"),
            "PYTHONDONTWRITEBYTECODE": "1",
            "PYTHONIOENCODING": "utf-8",
        }

        try:
            proc = subprocess.run(
                [sys.executable, "harness.py", str(inline_asserts)],
                cwd=tmpdir,
                env=clean_env,
                capture_output=True,
                text=True,
                timeout=timeout_seconds,
            )
            duration_ms = int((time.perf_counter() - start) * 1000)

            stdout_lines = []
            parsed_summary = None
            for line in proc.stdout.splitlines():
                if line.startswith("__SANDBOX_RESULT__"):
                    parsed_summary = json.loads(line[len("__SANDBOX_RESULT__") :])
                else:
                    stdout_lines.append(line)

            clean_stdout = "\n".join(stdout_lines).strip()[:2000]
            clean_stderr = proc.stderr.strip()[:2000]

            if parsed_summary:
                errs = parsed_summary.get("errors") or []
                if errs:
                    clean_stderr = (clean_stderr + "\n" + "\n".join(errs)).strip()[:2000]
                return {
                    "passed": bool(parsed_summary.get("passed")) and proc.returncode == 0,
                    "passed_count": int(parsed_summary.get("passed_count", 0)),
                    "failed_count": int(parsed_summary.get("failed_count", 0)),
                    "duration_ms": duration_ms,
                    "stdout": clean_stdout,
                    "stderr": clean_stderr,
                    "error_type": None if proc.returncode == 0 else "TestFailure",
                }

            return {
                "passed": False,
                "passed_count": 0,
                "failed_count": 1,
                "duration_ms": duration_ms,
                "stdout": clean_stdout,
                "stderr": clean_stderr or f"Exited with code {proc.returncode}",
                "error_type": "RuntimeError",
            }
        except subprocess.TimeoutExpired:
            return {
                "passed": False,
                "passed_count": 0,
                "failed_count": 1,
                "duration_ms": timeout_seconds * 1000,
                "stdout": "",
                "stderr": f"Execution timed out after {timeout_seconds}s",
                "error_type": "TimeoutError",
            }


def assert_isolated_environment() -> None:
    forbidden_env = [k for k in ("DATABASE_URL", "POSTGRES_URL", "GEMINI_API_KEY") if os.environ.get(k)]
    if forbidden_env:
        raise RuntimeError(
            f"Sandbox violation: secrets present in sandbox environment: {', '.join(forbidden_env)}"
        )


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", type=str, default="pipeline_artifacts/candidates.json")
    parser.add_argument("--output", type=str, default="pipeline_artifacts/test_results.json")
    args = parser.parse_args()

    assert_isolated_environment()

    input_path = Path(args.input)
    output_path = Path(args.output)
    output_path.parent.mkdir(parents=True, exist_ok=True)

    data = json.loads(input_path.read_text(encoding="utf-8"))
    results: dict[str, Any] = {}

    for item in data.get("candidates", []):
        prob = item["problem"]
        slug = prob["slug"]
        payload = item.get("payload")
        if not payload or item.get("generation_error"):
            results[slug] = {
                "passed": False,
                "passed_count": 0,
                "failed_count": 1,
                "duration_ms": 0,
                "stdout": "",
                "stderr": item.get("generation_error") or "Missing payload",
                "error_type": "GenerationError",
            }
            continue

        sections = payload["sections"]
        py_code = sections["code_explanation"]["code"]
        test_code = sections["testing"]["python_test_code"]
        summary = run_single_candidate(py_code, test_code)
        results[slug] = summary
        status_txt = "PASS" if summary["passed"] else "FAIL"
        print(
            f"[{status_txt}] #{prob['number']} {slug} "
            f"({summary['passed_count']} passed, {summary['failed_count']} failed, {summary['duration_ms']}ms)"
        )

    output_path.write_text(
        json.dumps({"run_id": data.get("run_id"), "results": results}, indent=2),
        encoding="utf-8",
    )


if __name__ == "__main__":
    main()
