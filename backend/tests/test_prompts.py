"""The coaching rules that matter most for teaching stay in the system prompt."""

from app.prompts import SYSTEM_PROMPT


def test_misconception_is_answered_at_level_1_depth():
    assert "Misconceptions come before depth" in SYSTEM_PROMPT
    assert "at level 1 depth, whatever level was requested" in SYSTEM_PROMPT


def test_asking_for_code_never_gets_a_bigger_hint():
    assert "never jump to a bigger level because they asked" in SYSTEM_PROMPT


def test_right_idea_means_student_writes_it():
    assert "ask them to write that part in their code and run the tests" in SYSTEM_PROMPT


def test_failed_required_checks_are_a_constraint_violation():
    assert "required checks failed" in SYSTEM_PROMPT
    assert '"constraint_violation"' in SYSTEM_PROMPT


def test_question_only_in_the_question_field():
    assert '"message" must not contain a question' in SYSTEM_PROMPT


def test_language_help_explains_one_construct_not_the_function():
    assert "Explain the construct, not their whole function" in SYSTEM_PROMPT
