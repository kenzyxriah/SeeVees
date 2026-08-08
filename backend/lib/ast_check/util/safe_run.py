import subprocess, tempfile, json, os, shlex, sys

def safe_run_python(code: str, timeout=5):

    with tempfile.NamedTemporaryFile("w", suffix=".py", delete=False) as t:
        t.write(code)
        path = t.name
    try:
        proc = subprocess.run([sys.executable, path], capture_output=True, text=True, timeout=timeout, check=False) # instead of sys.executable, i can write 'python'
        return {"stdout": proc.stdout, "stderr": proc.stderr, "returncode": proc.returncode}
    
       
    finally:
        os.unlink(path)
