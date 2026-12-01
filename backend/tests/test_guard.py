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


from app.guard import find_level_leak


def test_level1_blocks_technique_names():
    assert find_level_leak(1, "Consider a search that repeatedly cuts the range in half.") == "half"
    assert find_level_leak(1, "Try binary search.") == "binary search"


def test_level1_allows_observations_and_higher_levels_may_name_it():
    assert find_level_leak(1, "Notice what happens to a number's square as the number grows.") is None
    assert find_level_leak(2, "Binary search fits because squares grow with the number.") is None


C_STYLE_BLOCKED = [
    "int mid = lo + (hi - lo) / 2;",
    "long long ans = 0;",
    "for (int i = 0; i < n; i++) {",
    "while (lo <= hi) {",
    "if (mid * mid > x) hi = mid - 1;",
    "} else {",
    "return ans;",
    "#include <bits/stdc++.h>",
    "cout << ans << endl;",
    "std::vector<int> seen(n);",
    "public static int mySqrt(int x) {",
    "System.out.println(ans);",
    "Map<Integer, Integer> seen = new HashMap<>();",
    "function mySqrt(x) {",
    "const mid = Math.floor((lo + hi) / 2);",
    "let ans = 0;",
    "nums.forEach((n) => total += n);",
    "console.log(ans)",
    "}",
    "Use `Math.floor(x / 2)` here.",
    "Try `mid * mid > x` as your check.",
]

C_STYLE_ALLOWED = [
    "In C++ or Java, squaring a large int can overflow; think about the type you square in.",
    "In JavaScript, dividing two integers gives a decimal, so check how you round.",
    "Your loop stops one step early; what happens when the array has one element?",
    "Compare `mid` with the target before moving either boundary.",
    "Expected 2, got 4: your answer is larger than the true root.",
]


@pytest.mark.parametrize("text", C_STYLE_BLOCKED)
def test_blocks_cpp_java_js_code(text):
    assert find_code(text) is not None


@pytest.mark.parametrize("text", C_STYLE_ALLOWED)
def test_allows_plain_coaching_about_other_languages(text):
    assert find_code(text) is None
