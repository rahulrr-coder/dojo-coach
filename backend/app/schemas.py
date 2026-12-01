"""Request and response models. They follow the API contract in CLAUDE.md exactly."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Mode = Literal["start", "debug"]
Category = Literal[
    "syntax",
    "runtime",
    "logic",
    "edge_case",
    "efficiency",
    "constraint_violation",
    "unknown",
    "approach",  # used for "start" mode, before any test has run
]
Evidence = Literal["observed", "likely"]

MAX_TEXT = 8000
MAX_CODE = 12000


class Challenge(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str = ""
    title: str = ""
    statement: str = Field("", max_length=MAX_TEXT)
    constraints: str = Field("", max_length=MAX_TEXT)
    examples: str = Field("", max_length=MAX_TEXT)
    language: str = "python"
    opened_hints: list[str] = Field(default_factory=list, max_length=3)


class TestRun(BaseModel):
    model_config = ConfigDict(extra="ignore")

    passed: int = Field(0, ge=0)
    total: int = Field(0, ge=0)
    visible_input: str = Field("", max_length=MAX_TEXT)
    expected_output: str = Field("", max_length=MAX_TEXT)
    actual_output: str = Field("", max_length=MAX_TEXT)
    error_text: str = Field("", max_length=MAX_TEXT)


class CoachRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    challenge: Challenge
    code: str = Field("", max_length=MAX_CODE)
    test_run: TestRun = Field(default_factory=TestRun)
    history_summary: str = Field("", max_length=4000)
    mode: Mode = "start"
    level: int = Field(1, ge=1, le=3)
    student_reply: str = Field("", max_length=2000)


class CoachResponse(BaseModel):
    category: Category
    evidence: Evidence
    message: str
    question: str
    level: int = Field(ge=1, le=3)
