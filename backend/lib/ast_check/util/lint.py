import ast
from typing import Any

def lint_python(source: str) -> list[dict[str, Any]]:
    """
    Statically parse python snippet and return syntax diagnostics.

    Args:
        source (str): Python code snippet to check.

    Returns:
        list[dict[str, Any]]: A list containing a single syntax error diagnostic per
        invalid code, or an empty list when the code parses cleanly. Each diagnostic
        has line (1-based), col (0-based), endLine, endCol, message, severity, and source.
    """
    code = (source or "")

    try:
        ast.parse(code, mode="exec")
    except (SyntaxError, ValueError) as e:
        lineno = getattr(e, "lineno", 1) or 1
        offset = getattr(e, "offset", None)
        col = max(int(offset or 1) - 1, 0)
        msg = getattr(e, "msg", None) or str(e)
        return [{
            "line": lineno,
            "col": col,
            "endLine": lineno,
            "endCol": col + 1,
            "message": f"Syntax error: {msg}",
            "severity": "error",
            "source": "syntax",
        }]

    return []