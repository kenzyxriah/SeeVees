from .util.safe_run import safe_run_python
from .util.scan_code import scan_code, MaliciousCode
from .util.lint import lint_python

async def run(code: str, timeout: int = 60) -> dict:
    """
    Run code after scanning it for malicious code
    Args:
        code (str): Code to run
        timeout (int): Max seconds allowed for execution before the subprocess is killed
    Returns:
        dict: Result of the code execution
    """
    try:
        scan_code(code)
        return await safe_run_python(code, timeout=timeout)
    except MaliciousCode as e:
        return {"stdout": "blocked", "stderr": str(e), "returncode": 1}
    except Exception as e:
        return {"stdout": "error", "stderr": str(e), "returncode": 1}
    
__all__ = ["run", "lint_python"]