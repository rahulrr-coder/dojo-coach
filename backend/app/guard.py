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

# Inline `code` is fine for a short name like `mid` or `nums`, not for an expression.
_INLINE = re.compile(r"`([^`]+)`")
_EXPRESSION = re.compile(r"[=()\[\]{}:;]|\b(for|while|return|def|in range)\b")


def find_code(text: str) -> str | None:
    """Return a short reason if `text` contains code, else None."""
    if not text:
        return None
    if _FENCE.search(text):
        return "code fence"
    for line in text.splitlines():
        if _STATEMENT_LINE.match(line):
            return f"code-like line: {line.strip()[:60]}"
    for snippet in _INLINE.findall(text):
        if _EXPRESSION.search(snippet) or len(snippet) > 30:
            return f"inline code: {snippet[:60]}"
    return None


def is_safe(*texts: str) -> bool:
    return all(find_code(t) is None for t in texts)


# Level 1 is a nudge: it must not name the technique. A leak only costs a retry.
_LEVEL1_GIVEAWAYS = re.compile(
    r"\b(binary search|bisect\w*|half|halves|halving|midpoint|middle element|two[- ]pointers?|"
    r"sliding window|hash ?(map|set|table)|dictionary|prefix sums?|recursion|recursive|"
    r"dynamic programming|memoi[sz]\w*|greedy|bfs|dfs|breadth[- ]first|depth[- ]first|"
    r"heap|priority queue|stack|queue|sort the)\b",
    re.IGNORECASE,
)


def find_level_leak(level: int, *texts: str) -> str | None:
    """Return the giveaway word if a level-1 nudge names a technique, else None."""
    if level != 1:
        return None
    for text in texts:
        match = _LEVEL1_GIVEAWAYS.search(text or "")
        if match:
            return match.group(0)
    return None
