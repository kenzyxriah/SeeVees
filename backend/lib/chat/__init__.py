from .chat import *
from core.config import GROQ_API_KEY, HF_TOKEN

class GroqChat(BYOM):
    def __init__(self, system_prompt: str,  model: str = "openai/gpt-oss-120b", api_key: str = GROQ_API_KEY):
        super().__init__("groq", system_prompt, model, api_key)

class AnthropicChat(BYOM):
    def __init__(self, system_prompt: str, model: str, api_key: str):
        super().__init__("anthropic", system_prompt, model, api_key)
        
class HfChat(BYOM):
    def __init__(self, system_prompt: str, model: str = "moonshotai/Kimi-K2.6:novita", api_key: str = HF_TOKEN):
        super().__init__("huggingface", system_prompt, model, api_key)
        
__all__ = ["GroqChat", "AnthropicChat", "HfChat"]