from typing import Any

class BaseChat:
    """
    Base class for chat providers, handling core logic like session management
    and system prompt storage.
    """
    def __init__(self, system_prompt: str):
        self.system_prompt = system_prompt

    def create_session(self, user_msg: str) -> list[dict[str, Any]]:
        """
        Create a new chat session with the initial user message and system prompt. Returns a session history formatted

        Args:
            user_msg (str): The initial user message to start the session.

        Returns:
            List[dict[str, Any]]: The initialized session history.
        """
        return [
            {
                "role": "system",
                "content": [{"type": "text", "text": self.system_prompt}],
            },
            {"role": "user", "content": [{"type": "text", "text": user_msg}]},
        ]

    def update_session(
        self, session_chat: list[dict[str, Any]], user_msg: str = None, asst_msg: str = None
    ) -> list[dict[str, Any]]:
        """
        Update the chat session history with a new user or assistant message.
        Adds the provided message to the session history, ensuring only one message type is added at a time.

        Args:
            session_chat (List[dict[str, Any]]): The current session history.
            user_msg (str, optional): The user message to add. Defaults to None.
            asst_msg (str, optional): The assistant message to add. Defaults to None.

        Returns:
            List[dict[str, Any]]: The updated session history.

        Raises:
            ValueError: If both user_msg and asst_msg are provided, or if neither is provided.
        """
        if user_msg and asst_msg:
            raise ValueError("Cannot pass both user message and assistant message at the same time")
        if user_msg:
            session_chat.append({"role": "user", "content": [{"type": "text", "text": user_msg}] if isinstance(user_msg, str) else user_msg})
        elif asst_msg:
            session_chat.append({"role": "assistant", "content": [{"type": "text", "text": asst_msg}] if isinstance(asst_msg, str) else asst_msg})
        else:
            raise ValueError("Either user_msg or asst_msg must be provided.")
        return session_chat
