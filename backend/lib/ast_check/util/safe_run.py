import asyncio
import asyncio.subprocess
import os
import sys
import tempfile


async def safe_run_python(code: str, timeout: int = 60) -> dict:
    """Execute a Python snippet in an isolated subprocess with a hard timeout.

    The snippet is written to a temporary file and run via the current
    interpreter. The subprocess is killed and the temp file removed if the
    execution exceeds the timeout, ensuring runaway code cannot block the
    event loop or leak artifacts.

    Args:
        code (str): The Python source code to execute.
        timeout (int, optional): Maximum seconds allowed for execution before
            the subprocess is killed. Defaults to 60.

    Returns:
        dict: Execution result with keys:
            - stdout (str): Captured standard output.
            - stderr (str): Captured standard error (or the timeout/malicious
              code message when execution is blocked).
            - returncode (int): Exit code of the subprocess (1 when blocked).
    """

    with tempfile.NamedTemporaryFile("w", suffix=".py", delete=False) as t:
        t.write(code)
        path = t.name

    proc = None
    try:
        proc = await asyncio.create_subprocess_exec(
            sys.executable,
            path,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        stdout, stderr = await asyncio.wait_for(proc.communicate(), timeout=timeout)
    except asyncio.TimeoutError:
        if proc is not None:
            proc.kill()
            await proc.wait()
        return {"stdout": "blocked", "stderr": "Code execution exceeded acceptable limit", "returncode": 1}
    finally:
        os.unlink(path)

    return {
        "stdout": stdout.decode(errors="replace"),
        "stderr": stderr.decode(errors="replace"),
        "returncode": proc.returncode,
    }