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
