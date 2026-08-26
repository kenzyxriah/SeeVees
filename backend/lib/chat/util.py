from typing import Optional

def format_message(msg):
    
    if isinstance(msg, list) and len(msg) > 0 and isinstance(msg[0], dict) and "role" in msg[0]:
        return msg
    
    if isinstance(msg, dict) and "role" in msg and "content" in msg:
        return [msg]
    
    if isinstance(msg, str):
        return [{"role": "user", "content": msg}]

    # List of content blocks (all dicts with "type")
    elif isinstance(msg, list) and all(isinstance(i, dict) and "type" in i for i in msg):
        return [{"role": "user", "content": msg}]

    elif isinstance(msg, list) and all(isinstance(i, str) for i in msg):
        return [{"role": "user", "content": [{"type": "text", "text": i} for i in msg]}]

    else:
        raise TypeError(f"Unsupported message type: {type(msg)}")

def extract_validation_failed(exc: Exception) -> Optional[str]:
    """
    Return the malformed generation from a structured-output validation error `json_validate_failed`.

    Args:
        exc (Exception): The exception raised by the provider.

    Returns:
        Optional[str]: The failed generation text, or None if not a JSON validation failure.
    """
    error = (getattr(exc, "body", None) or {}).get("error") or {}
    if error.get("code") != "json_validate_failed":
        return None
    failed = error.get("failed_generation")
    return failed if isinstance(failed, str) and failed.strip() else None