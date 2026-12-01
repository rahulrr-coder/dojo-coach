import pytest

from app.guard import find_code

BLOCKED = [
    "Try this:\n```python\nlo, hi = 0, x\n```",
    "def my_sqrt(x):",
    "while lo <= hi:",
    "mid = (lo + hi) // 2",
    "return mid",
    "for i in range(n):",
    "Use `nums[i] + nums[j] == target` to check.",
    "print(answer)",
    "import math",
]

ALLOWED = [
    "What property of squaring might help you rule out possibilities?",
    "Your loop checks every pair, which is about 50 million checks when n is 10,000.",
    "Think about what `mid` should be compared with.",
    "If increasing the input always increases its square, how could you narrow your search?",
    "Expected [1, 2], got [0, 0]: the same element was used twice.",
    "Return the index, not the value.",
]


@pytest.mark.parametrize("text", BLOCKED)
def test_blocks_code(text):
    assert find_code(text) is not None


@pytest.mark.parametrize("text", ALLOWED)
def test_allows_plain_coaching(text):
    assert find_code(text) is None
