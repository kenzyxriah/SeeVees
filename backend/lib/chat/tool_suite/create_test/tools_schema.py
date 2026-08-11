from typing import Literal, Optional
from pydantic import BaseModel, Field, field_validator, model_validator


class GeneratedQuestion(BaseModel):
    """A single question generated for a test, mirroring the Question payload."""

    type: Literal["MCQ", "CODING", "ESSAY"] = Field(
        description="The question type to create."
    )
    content: str = Field(
        ...,
        min_length=10,
        max_length=200,
        description="The question text or prompt shown to the candidate.",
    )
    options: Optional[dict[str, str]] = Field(
        default=None,
        description="For MCQ only: a map of option keys (A, B, C, ...) to their text.",
    )
    correct_answer: str = Field(
        default="",
        description="The correct answer. For MCQ this is the correct option key "
        "(e.g. 'A'). For CODING this is the exact expected stdout. For ESSAY leave "
        "this empty. ",
    )
    test_cases: Optional[dict] = Field(
        default=None,
        description="Extra grading metadata only ESSAY questions provide a rubric "
        "dict like {'rubric': '<grading notes>'}. None for MCQ/CODING.",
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
            if self.correct_answer not in self.options:
                raise ValueError(
                    f"MCQ correct_answer '{self.correct_answer}' must be one of the option keys {list(self.options.keys())}."
                )
        return self


class TestGenerationOutput(BaseModel):
    """Structured output for a generated test draft."""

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