"""Request and response models. They follow the API contract in CLAUDE.md exactly."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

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
# UMPIRE: Understand, Match a known pattern, Plan, Implement, Review, Evaluate.
Stage = Literal["understand", "match", "plan", "implement", "review", "evaluate"]
Language = Literal["python", "cpp", "java", "javascript"]
# v3: the site the student is on, the thinking-ladder phase and the student's skill level.
Site = Literal["dojo", "leetcode", "hackerrank"]
Phase = Literal["understand", "brute_force", "optimise", "plan", "build"]
SkillLevel = Literal["beginner", "intermediate", "advanced"]

LANGUAGE_ALIASES = {
    "python": "python", "python3": "python", "py": "python",
    "cpp": "cpp", "c++": "cpp", "cplusplus": "cpp",
    "java": "java",
    "javascript": "javascript", "js": "javascript", "node": "javascript", "nodejs": "javascript", "node.js": "javascript",
}
LANGUAGE_NAMES = {"python": "Python", "cpp": "C++", "java": "Java", "javascript": "JavaScript (Node.js)"}

MAX_TEXT = 8000
MAX_CODE = 12000


class Challenge(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str = ""
    title: str = ""
    statement: str = Field("", max_length=MAX_TEXT)
    constraints: str = Field("", max_length=MAX_TEXT)
    examples: str = Field("", max_length=MAX_TEXT)
    language: Language = "python"
    opened_hints: list[str] = Field(default_factory=list, max_length=3)

    @field_validator("language", mode="before")
    @classmethod
    def _normalise_language(cls, value):
        if value is None or value == "":
            return "python"
        key = str(value).strip().lower()
        if key not in LANGUAGE_ALIASES:
            raise ValueError("language must be one of python, cpp, java, javascript")
        return LANGUAGE_ALIASES[key]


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
    # v3 fields are optional so an older extension build still works.
    site: Site = "dojo"
    phase: Phase = "understand"
    skill_level: SkillLevel = "intermediate"


class CoachResponse(BaseModel):
    category: Category
    evidence: Evidence
    message: str
    question: str
    level: int = Field(ge=1, le=3)
    stage: Stage
    # v3: always the requested phase; true only when the student's reply shows it (start mode only).
    phase: Phase = "understand"
    phase_done: bool = False
