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