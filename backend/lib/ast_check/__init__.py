from .util.safe_run import safe_run_python
from .util.scan_code import scan_code, MaliciousCode
from .util.lint import lint_python

def run(code: str)-> dict:
    """
    Run code after scanning it for malicious code
    Args:
        code (str): Code to run
    Returns:
        dict: Result of the code execution
    """
    try:
        scan_code(code)
        return safe_run_python(code)
    except MaliciousCode as e:
        return {"stdout": "blocked", "stderr": str(e), "returncode": 1}
    except Exception as e:
        return {"stdout": "error", "stderr": str(e), "returncode": 1}
    
__all__ = ["run", "lint_python"]