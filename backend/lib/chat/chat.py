import litellm
import json, inspect
from typing import Any, Optional, Tuple, Type, TypeVar
from pydantic import BaseModel
from fastapi import HTTPException, status
from litellm.exceptions import (
    BadRequestError,
    AuthenticationError,
    RateLimitError,
    ContextWindowExceededError,
    APIConnectionError,
    ServiceUnavailableError,
    BadGatewayError,
    InternalServerError,
    PermissionDeniedError,
    NotFoundError,
    APIError,
)
from .base_class import BaseChat
from .util import *
from common.logger import logger

litellm.modify_params = True

T = TypeVar("T", bound=BaseModel)


class BYOM(BaseChat):
    """
    Bring Your Own Model (BYOM) provides a unified, high-performance interface 
    for diverse LLM providers including Groq, HuggingFace, and Anthropic via LiteLLM.
    
    """

    def __init__(
        self,
        provider: str,
        system_prompt: str,
        model: str,
        api_key: str,
        base_url: Optional[str] = None
    ):
        """
        Initialize the BYOM class with a system prompt and provider configuration.

        Args:
            system_prompt (str): The system prompt or instruction for the chat model.
            model (str): The model name or ID.
            provider (str): The model provider.
            api_key (str): The API key for the provider.
            base_url (str, optional): The custom API base URL.
        """
        super().__init__(system_prompt)
        
        self.provider = provider.lower()
        self.api_key = api_key
        self.base_url = base_url
        self.model = model
        
        if self.provider == "huggingface" and ":" in self.model:
            parts = self.model.split(":")
            self.model = f"huggingface/{parts[1]}/{parts[0]}"


    async def generate_stream(
        self,
        user_msg: str | list[dict],
        temperature: float = 0.5,
        max_tokens: int = 4096,
        **kwargs
    ):
        """
        Generate a streaming response from the BYOM model using LiteLLM, yielding chunks as they arrive.

        Args:
            user_msg (str | list[dict]): The user input to send to the model. Can be a string or a list of message dicts.
            temperature (float, optional): Sampling temperature for response generation. Defaults to 0.5.
            max_tokens (int, optional): Maximum tokens to generate. Defaults to 4096.

            **kwargs: Additional keyword arguments to pass to the LiteLLM acompletion API.

        Yields:
            str: Chunks of the generated response content.
        """

        messages = []
        if isinstance(user_msg, str) or not (user_msg[0].get('role') or "").lower() == "system":
            messages.extend([{"role": "system", "content": [{"type": "text", "text": self.system_prompt}]}])
        
        messages.extend(format_message(user_msg))

        completion = await litellm.acompletion(
            model=self.model,
            custom_llm_provider=self.provider,
            messages=messages,
            api_key=self.api_key,
            base_url=self.base_url,
            temperature=temperature,
            max_tokens=max_tokens,
            stream=True
        )

        async for chunk in completion:
            if not chunk.choices:
                continue
            content = chunk.choices[0].delta.content
            if content:
                yield content


    async def generate_tool_calls(
        self,
        user_msg: str | list[dict],
        temperature: float = 0.5,
        tools_schema: Optional[list[dict]] = None,
        **kwargs
    ) -> Tuple[Optional[list[Any]], dict]:
        """
        Generate a response from the chat model, supporting system prompts, response schemas, and optional tool/function calling.

        Args:
            user_msg (str | list[dict]): The user input to send to the model.
            temperature (float, optional): Sampling temperature for response generation. Defaults to 0.5.
            tools_schema (list[dict], optional): Schema/description of tools available for function calling.

        Returns:
             (tool_calls, message): A tuple containing the list of tool calls (or None) 
                                and the complete message object.
        """

        messages = []
        if isinstance(user_msg, str) or not (user_msg[0].get('role') or "").lower() == "system":
            messages.extend([{"role": "system", "content": [{"type": "text", "text": self.system_prompt}]}])
            
        messages.extend(format_message(user_msg))

        completion = await litellm.acompletion(
            model=self.model,
            custom_llm_provider=self.provider,
            messages=messages,
            tools=tools_schema,
            api_key=self.api_key,
            base_url=self.base_url,
            temperature=temperature,
        )

        if not completion.choices:
            raise ValueError(f"No response returned from LiteLLM for model {self.model} via provider {self.provider}")
            
        message_obj = completion.choices[0].message
        message_dict = message_obj.model_dump(exclude_none=True) if hasattr(message_obj, "model_dump") else dict(message_obj)
        
        return message_obj.tool_calls, message_dict


    async def structured_output(
        self,
        user_msg: str | list[dict],
        response_format: Type[T] | dict,
        temperature: float = 0.5,
        max_tokens: int = 4096,
        max_retries: int = 2,
        **kwargs
    ) -> dict:
        """
        Generate a structured response from the chat model using a specified response schema with valid retries on a provider `json_validate_failed` error

        Args:
            user_msg (str | list[dict]): The user input to send to the model. Can be a raw string or a list of message dicts in OpenAI chat format.
            response_format (Type[T]): A Pydantic model (or compatible schema class) defining the expected structure of the response.
            temperature (float, optional): Sampling temperature for response generation. Lower values make the output more deterministic. Defaults to 0.5.
            max_tokens (int, optional): Maximum number of tokens to generate in the response. Defaults to 4096.
            max_retries (int, optional): Number of repair retries after a JSON validation failure. Defaults to 2.

            **kwargs: Additional keyword arguments to pass to the completion API.

        Raises:
            Exception: If the model refuses to comply with the prompt (`msg.refusal` is set),
                or if structured generation keeps failing after all repair retries.

        Returns:
            dict: The structured response content as a standard Python dictionary.
        """
        messages = []
        if isinstance(user_msg, str) or not (user_msg[0].get('role') or "").lower() == "system":
            messages.extend([{"role": "system", "content": [{"type": "text", "text": self.system_prompt }]}])
        elif (user_msg[0].get('role') or "").lower() == "system":
            sys_text = user_msg[0]['content'][0].get('text', '')
            user_msg[0]['content'][0]['text'] = sys_text 

        messages.extend(format_message(user_msg))

        for attempt in range(max_retries + 1):
            try:
                completion = await litellm.acompletion(
                    model=self.model,
                    custom_llm_provider=self.provider,
                    messages=messages,
                    api_key=self.api_key,
                    base_url=self.base_url,
                    temperature=temperature,
                    max_tokens=max_tokens,
                    response_format=response_format
                )

                if not completion.choices:
                    raise HTTPException(
                        status_code=status.HTTP_502_BAD_GATEWAY,
                        detail="AI provider returned no response. Please try again later."
                    )

                content = completion.choices[0].message.content

                if isinstance(content, dict):
                    return content

                return json.loads(content)

            except BadRequestError as e:
                failed = extract_validation_failed(e)
                if failed is None or attempt >= max_retries:
                    raise map_provider_error(e) if failed is None else e
                messages.extend([
                    {"role": "assistant", "content": [{"type": "text", "text": failed}]},
                    {"role": "user", "content": [{"type": "text", "text": "The output above failed JSON schema validation. Return the corrected JSON only, matching the required schema exactly."}]},
                ])
                logger.warning(f"Structured output JSON validation failed; retrying with feedback ({attempt + 1}/{max_retries})")

            except (AuthenticationError, RateLimitError, ContextWindowExceededError,
                    APIConnectionError, ServiceUnavailableError, BadGatewayError,
                    InternalServerError, PermissionDeniedError, NotFoundError, APIError) as e:
                raise map_provider_error(e)
    
    async def get_response(self, history: list[dict], available_tools: dict = {}, tools_def: list = None, stream = False):
        """Tool round trip, then stream the final answer.

        Args:
            history (list[dict]): Full chat history (system + prior turns + current
                user message) in OpenAI message format.
            available_tools (dict, optional): Map of tool name -> callable.
            tools_def (list, optional): OpenAI-style ``tools`` schemas.
            stream (bool): If True, yields each tool result as an SSE ``data:`` event.

        Yields:
            str: An SSE ``data:`` event per tool result (when ``stream`` is on),
            then the streamed final-answer text chunks.

        Raises:
            ValueError: If the model returns no completion during the tool-call step.
        """
        tool_calls, message_dict = await self.generate_tool_calls(user_msg=history, tools_schema=tools_def)

        if tool_calls:
            history.append(message_dict)

            for tool_call in tool_calls:
                fn_name = tool_call.function.name
                fn_args = json.loads(tool_call.function.arguments)

                tool_fn = available_tools.get(fn_name)
                if tool_fn is not None:
                    result = tool_fn(**fn_args)
                    if inspect.isawaitable(result):
                        result = await result
                    if fn_name == "generate_test_draft" and stream:
                        yield f"data: {json.dumps({'tool': fn_name, 'result': result})}\n\n"
                        result = "Quiz Generated, Ready for Review"

                    history.append({
                        "role": "tool",
                        "tool_call_id": tool_call.id,
                        "name": fn_name,
                        "content": json.dumps(result) if not isinstance(result, str) else result,
                    })

        async for chunk in self.generate_stream(history):
            yield chunk