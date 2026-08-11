from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class Option(BaseModel):
    """A single MCQ option in strict structured-output form."""

    model_config = ConfigDict(extra="forbid")

    key: str = Field(description="Option key, e.g. 'A'.")
    text: str = Field(description="The option text shown to the candidate.")


class GeneratedQuestion(BaseModel):
    """A single question generated for a test, mirroring the Question payload.
    """

    model_config = ConfigDict(extra="forbid")

    type: Literal["MCQ", "CODING", "ESSAY"] = Field(
        description="The question type to create."
    )
    content: str = Field(
        ...,
        min_length=10,
        max_length=200,
        description="The question text or prompt shown to the candidate.",
    )
    options: list[Option] = Field(
        default=[],
        description="For MCQ only: the option keys (A, B, C, ...) and their text. "
        "Empty for CODING and ESSAY.",
    )
    correct_answer: str = Field(
        default="",
        description="The correct answer. For MCQ this is the correct option key "
        "(e.g. 'A'). For CODING this is the exact expected stdout. For ESSAY leave this empty.",
    )
    rubric: str = Field(
        default="",
        description="For ESSAY only: grading criteria/notes. Empty for MCQ and CODING.",
    )
    points: int = Field(
        default=5,
        ge=1,
        description="How many points the question is worth.",
    )

    @field_validator("correct_answer")
    @classmethod
    def normalize_correct_answer(cls, correct_answer: str, info) -> str:
        if info.data.get("type") == "ESSAY":
            return ""
        return (correct_answer or "").strip()

    @model_validator(mode="after")
    def validate_mcq_correct_answer(self) -> "GeneratedQuestion":
        if self.type == "MCQ":
            if not self.options:
                raise ValueError("MCQ questions must have options.")
            option_keys = [o.key for o in self.options]
            if self.correct_answer not in option_keys:
                raise ValueError(
                    f"MCQ correct_answer '{self.correct_answer}' must be one of the option keys {option_keys}."
                )
        return self


class TestGenerationOutput(BaseModel):
    """Structured output for a generated test draft."""

    model_config = ConfigDict(extra="forbid")

    test_title: str = Field(
        ...,
        min_length=3,
        max_length=255,
        description="A concise, professional title for the generated test.",
    )
    generated_questions: list[GeneratedQuestion] = Field(
        ...,
        min_length=1,
        description="All questions generated for the test, including MCQ, CODING, "
        "and ESSAY types as appropriate for the topic.",
    )
