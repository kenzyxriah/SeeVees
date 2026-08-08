import ast, os
import re, json
from typing import Any, Dict, List, Optional, Tuple

class MaliciousCode(Exception):
    """Exception raised when potentially malicious code is detected.

    Attributes:
        code_snippet -- the snippet that caused the error
        message -- explanation of the error
    """
    def __init__(self, code_snippet: str, message="Malicious code detected"):
        super().__init__(f"{message}: '{code_snippet}'")
        self.code_snippet = code_snippet
        self.message = message

    

# ---------- Config ----------
INSTALL_PATTERNS = [
    r"\b(pip|pip3)\s+install\b",
    r"\bpython(?:\d(?:\.\d)?)?\s+-m\s+pip\b",
    r"\bget-pip\.py\b",
    r"\b(wget|curl)\b.*\|.*bash",
    r"\b(wget|curl)\s+http",
    r"\bapt-get\s+install\b",
    r"\beasy_install\b",
    r"\bsetup\.py\s+install\b",
    r"\bpip\.main\b",
    r"\bensurepip\b",
]
RE_INSTALL = re.compile("|".join(f"(?:{p})" for p in INSTALL_PATTERNS), re.IGNORECASE | re.DOTALL)

IMPORT_INSTALL_BLACKLIST = {
    "socket","pip","subprocess", "ensurepip",
    "shutil", "ctypes", "importlib", "venv",
    "setuptools","pkg_resources","distutils", 
    "builtins"
}

# -----------------------------------------
# HARDENING EXTENSIONS (safe)
# -----------------------------------------
DANGEROUS_FUNCS = {
    "os": {"system", "popen", "spawn", "execl", "execv", "execvp", "getenv", "putenv", "environ"},
    "subprocess": {"run", "call", "Popen", "check_call", "check_output"},
    "importlib": {"import_module"},
    "decouple": {"config", "AutoConfig"}
}

DANGEROUS_BUILTINS = {"exec", "eval", "compile", "__import__", "environ", "__dict__", "__globals__", 
                      "__subclasses__", "__builtins__", "func_globals", "__mro__"}

FORBIDDEN_PATHS = {"/etc/passwd", "/var/run/docker.sock", "/proc/self/environ"}


ENCODING_FUNCS = {
    "a85decode", "b85decode", "hexlify", "unhexlify"
}


def detect_alias_imports(tree: ast.AST) -> Dict[str, str]:
    """
    Build a map of import aliases to their real module paths.

    Args:
        tree (ast.AST): Parsed syntax tree.

    Returns:
        Dict[str, str]: Mapping from alias name (or original name if no alias) to the imported
        module path.
    """
    alias_map = {}
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                alias_map[alias.asname or alias.name] = alias.name
        elif isinstance(node, ast.ImportFrom):
            mod = node.module
            for alias in node.names:
                alias_map[alias.asname or alias.name] = f"{mod}.{alias.name}" if mod else alias.name
    return alias_map


# ---------- Helpers ----------
def fold_constant_string(node: ast.AST) -> Optional[str]:
    """
    Try to fold an AST node into a constant string value.

    This is used to detect hidden/dynamic module names and command strings where the code
    is attempting to obscure behavior using concatenation or formatted strings.

    Args:
        node (ast.AST): Node to fold.

    Returns:
        Optional[str]: The folded string if it can be statically determined, otherwise None.
    """
    if isinstance(node, ast.Constant) and isinstance(node.value, str):
        return node.value
    if isinstance(node, ast.BinOp) and isinstance(node.op, ast.Add):
        left = fold_constant_string(node.left)
        right = fold_constant_string(node.right)
        if left is not None and right is not None:
            return left + right
    if isinstance(node, ast.JoinedStr):
        parts: List[str] = []
        for value in node.values:
            if isinstance(value, ast.FormattedValue):
                const = fold_constant_string(value.value)
                if const is None:
                    return None
                parts.append(const)
            elif isinstance(value, ast.Constant) and isinstance(value.value, str):
                parts.append(value.value)
            else:
                return None
        return "".join(parts)
    return None


def attr_chain(node: ast.AST) -> Tuple[Optional[str], List[str]]:
    """
    Resolve the base name and attribute chain for an attribute expression.

    Example: for `subprocess.check_output`, this returns `("subprocess", ["check_output"])`.

    Args:
        node (ast.AST): AST node that is expected to represent an attribute access chain.

    Returns:
        Tuple[Optional[str], List[str]]: Base name (if resolvable) and the attribute names in
        access order.
    """
    attrs: List[str] = []
    cur = node
    base_name = None

    while isinstance(cur, ast.Attribute):
        attrs.append(cur.attr)
        cur = cur.value

    if isinstance(cur, ast.Name):
        base_name = cur.id
    elif (
        isinstance(cur, ast.Call)
        and isinstance(cur.func, ast.Name)
        and cur.func.id == "Path"
    ):
        base_name = "Path"

    return base_name, list(reversed(attrs))



def scan_code(code: str) :
    """
    Scan generated code and block unsafe patterns.

    Args:
        code (str): Python code string, optionally wrapped in fenced code blocks.

    Returns:
        None: Returns nothing when the code passes the safety checks.

    Raises:
        SyntaxError: Re-raised when the code cannot be parsed.
        MaliciousCode: Raised when unsafe patterns are detected.
    """
    findings: List[Dict[str, Any]] = []

    try:
        code = re.sub(r"^```[a-zA-Z0-9]*\n|\n```$", "", code.strip())
        tree = ast.parse(code)
    except SyntaxError:
        raise

    # Imports
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                mod = alias.name
                for bad in IMPORT_INSTALL_BLACKLIST:
                    if mod == bad or mod.startswith(bad + "."):
                        findings.append({"type": "import_blacklist", "module": mod})

        elif isinstance(node, ast.ImportFrom):
            mod = node.module or ""
            for bad in IMPORT_INSTALL_BLACKLIST:
                if (
                    mod == bad
                    or mod.startswith(bad + ".")
                    or any(alias.name == bad for alias in node.names)
                ):
                    findings.append({
                        "type": "importfrom_blacklist",
                        "module": mod,
                        "names": [a.name for a in node.names],
                    })

    # Dynamic import patterns & sys.modules access
    for node in ast.walk(tree):
        if (
            isinstance(node, ast.Call)
            and isinstance(node.func, ast.Name)
            and node.func.id == "__import__"
        ):
            arg0 = node.args[0] if node.args else None
            const = fold_constant_string(arg0) if arg0 is not None else None
            if const is None:
                findings.append({"type": "obfuscated_str", "detail": "dynamic_import"})
            findings.append({"type": "dynamic_import", "detail": const or "<non-constant>"})

        if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute):
            base, attrs = attr_chain(node.func)
            if base == "importlib" and attrs and attrs[-1] == "import_module":
                arg0 = node.args[0] if node.args else None
                const = fold_constant_string(arg0) if arg0 is not None else None
                if const is None:
                    findings.append({"type": "obfuscated_str", "detail": "dynamic_import"})
                findings.append({"type": "dynamic_import", "detail": const or "<non-constant>"})

        if isinstance(node, ast.Subscript):
            val = node.value
            if isinstance(val, ast.Attribute):
                b, a = attr_chain(val)
                if b == "sys" and a and a[-1] == "modules":
                    idx = node.slice
                    const = None
                    if isinstance(idx, ast.Constant) and isinstance(idx.value, str):
                        const = idx.value
                    findings.append({"type": "sys_modules_access", "detail": const or "<non-constant>"})


    # Calls: open/write, subprocess, os.system, shutil, pathlib writes, tempfile
    # Calls: subprocess, os.system, shutil
    for node in ast.walk(tree):
        if not isinstance(node, ast.Call):
            continue

        func = node.func

        if isinstance(func, ast.Attribute):
            base, attrs = attr_chain(func)

            # Subprocess checks
            if base == "subprocess":
                cmd_arg = node.args[0] if node.args else None
                const_cmd = None

                if cmd_arg is not None:
                    const_cmd = fold_constant_string(cmd_arg)

                    if isinstance(cmd_arg, ast.List):
                        parts = []
                        allc = True
                        for elt in cmd_arg.elts:
                            s = fold_constant_string(elt)
                            if s is None:
                                allc = False
                                break
                            parts.append(s)
                        if allc:
                            const_cmd = " ".join(parts)

                if cmd_arg is not None and const_cmd is None:
                    findings.append({"type": "obfuscated_str", "detail": "dynamic_subprocess_command"})
                findings.append({
                    "type": "subprocess_use",
                    "detail": ".".join([base] + attrs) if attrs else base,
                    "const_cmd": const_cmd
                })

                if const_cmd and RE_INSTALL.search(const_cmd):
                    findings.append({"type": "subprocess_installer_command", "detail": const_cmd})

            # OS execution checks
            if base == "os" and attrs and attrs[-1] in {"system", "popen", "execl", "execv", "execvp"}:
                cmd_arg = node.args[0] if node.args else None
                const_cmd = fold_constant_string(cmd_arg) if cmd_arg is not None else None

                findings.append({
                    "type": "os_exec",
                    "detail": ".".join([base] + attrs),
                    "const_cmd": const_cmd
                })

                if cmd_arg is not None and const_cmd is None:
                    findings.append({"type": "obfuscated_str", "detail": "dynamic_os_exec_command"})
                if const_cmd and RE_INSTALL.search(const_cmd):
                    findings.append({"type": "os_exec_installer", "detail": const_cmd})

            # Shutil checks
            if base == "shutil" and attrs and attrs[-1].startswith("copy"):
                findings.append({"type": "shutil_copy", "detail": ".".join([base] + attrs)})

    # String literal scan for installer patterns and site-packages mentions
    for node in ast.walk(tree):
        val = fold_constant_string(node) 
        
        if val and isinstance(val, str):
            if RE_INSTALL.search(val):
                findings.append({"type": "string_installer_pattern", "detail": val[:200]})
            
            # 2. Check for site-packages manipulation
            if "site-packages" in val or "dist-packages" in val:
                findings.append({"type": "site_packages_path", "detail": val[:200]})
                
            # 3. Check for explicitly forbidden paths
            for bad_path in FORBIDDEN_PATHS:
                if bad_path in val:
                    findings.append({
                        "type": "forbidden_path_literal", 
                        "detail": f"Attempted to reference highly restricted path: {bad_path}"
                    })

    # exec/eval/compile scan
    for node in ast.walk(tree):
        if (
            isinstance(node, ast.Call)
            and isinstance(node.func, ast.Name)
            and node.func.id in {"exec", "eval", "compile"}
        ):
            findings.append({"type": "dynamic_exec", "detail": node.func.id})

    # Builtin usage (non-call) of dangerous names
    for node in ast.walk(tree):
        if isinstance(node, ast.Name) and node.id in DANGEROUS_BUILTINS:
            findings.append({"type": "dangerous_builtin_usage", "detail": node.id})
        elif isinstance(node, ast.Attribute) and node.attr in DANGEROUS_BUILTINS:
            findings.append({"type": "dangerous_builtin_attr", "detail": node.attr})
            
    # Aliased imports detection
    alias_map = detect_alias_imports(tree)

    for alias, real in alias_map.items():
        for bad in IMPORT_INSTALL_BLACKLIST:
            if real.startswith(bad):
                findings.append({"type": "alias_blacklist", "alias": alias, "real": real})


    # getattr() dynamic attribute resolution
    for node in ast.walk(tree):
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id == "getattr":
            if len(node.args) < 2:
                continue
            obj = node.args[0]
            attr = node.args[1]
            attr_val = fold_constant_string(attr)

            if isinstance(obj, ast.Name) and obj.id in alias_map:
                real = alias_map[obj.id]
                if real in DANGEROUS_FUNCS:
                    attrs = DANGEROUS_FUNCS[real]
                    if attr_val in attrs:
                        findings.append({"type": "module_danger", "module": real, "attr": attr_val})
            elif isinstance(obj, ast.Name) and obj.id == "__builtins__":
                if attr_val in DANGEROUS_BUILTINS or attr_val is None:
                    findings.append({"type": "builtin_danger", "attr": attr_val or "<dynamic>"})


    # base64 / hex decoding leading to exec
    for node in ast.walk(tree):
        if isinstance(node, ast.Call):
            if isinstance(node.func, ast.Attribute) and node.func.attr in ENCODING_FUNCS:
                findings.append({"type": "encoded_payload", "attr": node.func.attr})

    # Indirect subprocess commands via variables
    for node in ast.walk(tree):
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute):
            base, attrs = attr_chain(node.func)
            if base == "subprocess" and attrs[-1] in DANGEROUS_FUNCS:
                # Command not constant → potentially dangerous
                if node.args:
                    if fold_constant_string(node.args[0]) is None:
                        findings.append({"type": "dynamic_subprocess_command", "detail": "non-constant command"})


    
    if len(findings) > 0:
        raise MaliciousCode(code, message = json.dumps(findings))
