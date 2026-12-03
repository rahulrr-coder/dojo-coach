"""No-code guard (hard rule 1): reject any coaching text that contains code.

It is deliberately strict. A false alarm only costs a retry; leaked code breaks
the product's main promise.
"""

import re

_FENCE = re.compile(r"```|~~~")

# A whole line that looks like a Python statement.
_STATEMENT_LINE = re.compile(
    r"""^\s*(
        (def|class)\s+\w+\s*[(:]                       # def f( / class A:
      | (for|while|if|elif|with|try|except)\b.*:\s*$   # block headers ending in ':'
      | else\s*:\s*$
      | (return|yield|import|from\s+\S+\s+import|raise|lambda)\b\s*\S
      | [A-Za-z_][\w.\[\]]*\s*(=|\+=|-=|\*=|//=|/=)\s*\S+.*   # x = ..., a[i] += ...
      | print\s*\(
    )""",
    re.VERBOSE,
)

# C++, Java and JavaScript statements.
_C_STYLE_LINE = re.compile(
    r"""^\s*(
        \#include\b | using\s+namespace\b
      | (public|private|protected|static|final)\b.*[({]
      | ((unsigned|signed|long|short)\s+)*(int|long|double|float|char|bool|boolean|auto|void|string|String|var|let|const|vector\s*<[^>]*>|List\s*<[^>]*>|Map\s*<[^>]*>|Set\s*<[^>]*>)\s+[A-Za-z_]\w*(\s*\[\s*\])?\s*(=|;|\(|,|\[)
      | (for|while|if|switch)\s*\(.*\)
      | (else\b.*\{|\}\s*else\b)
      | function\b\s*\w*\s*\(
      | (class|interface)\s+\w+.*\{
      | [{}]\s*;?\s*$
      | return\b.*;
      | .*\b(cout|cin)\s*(<<|>>)
      | .*\bstd::\w+
      | .*\b(System\.out\.print\w*|console\.log|Math\.(sqrt|pow|floor)|Integer\.parseInt|Scanner)\s*\(
      | .*=>\s*[{(\w]
      | .*[=(\[\])}]\s*;\s*$
      | .*\b\w+\s*(=|\+=|-=|\*=|/=)\s*[^=\s].*;\s*$
    )""",
    re.VERBOSE,
)

# Inline `code` is fine for a short name like `mid` or `nums`, not for an expression.
_INLINE = re.compile(r"`([^`]+)`")
_EXPRESSION = re.compile(r"[=()\[\]{}:;<>+*/%&|!]|->|\b(for|while|return|def|in range|new|function)\b")


def find_code(text: str) -> str | None:
    """Return a short reason if `text` contains code, else None."""
    if not text:
        return None
    if _FENCE.search(text):
        return "code fence"
    for line in text.splitlines():
        if _STATEMENT_LINE.match(line) or _C_STYLE_LINE.match(line):
            return f"code-like line: {line.strip()[:60]}"
    for snippet in _INLINE.findall(text):
        if _EXPRESSION.search(snippet) or len(snippet) > 30:
            return f"inline code: {snippet[:60]}"
    return None


def is_safe(*texts: str) -> bool:
    return all(find_code(t) is None for t in texts)


# A nudge, and the early thinking-ladder phases, must not name the technique. A leak only costs a retry.
_LEVEL1_GIVEAWAYS = re.compile(
    r"\b(binary search|bisect\w*|half|halves|halving|midpoint|middle element|two[- ]pointers?|"
    r"sliding window|hash ?(map|set|table)|dictionary|prefix sums?|recursion|recursive|"
    r"dynamic programming|memoi[sz]\w*|greedy|bfs|dfs|breadth[- ]first|depth[- ]first|"
    r"heap|priority queue|stack|queue|sort the)\b",
    re.IGNORECASE,
)


def leak_check_applies(level: int, phase: str | None) -> bool:
    """Should technique names be blocked for this hint?

    Start mode (v3): any level in `understand` and `brute_force`, level 1 in `optimise`.
    `plan` and `build` may name techniques. `phase=None` is debug mode (or a v2 caller): level 1 only.
    """
    if phase in ("understand", "brute_force"):
        return True
    return level == 1 and phase in (None, "optimise")


def find_level_leak(level: int, *texts: str, phase: str | None = None) -> str | None:
    """Return the giveaway word if a hint names a technique it must not name yet, else None."""
    if not leak_check_applies(level, phase):
        return None
    for text in texts:
        match = _LEVEL1_GIVEAWAYS.search(text or "")
        if match:
            return match.group(0)
    return None
