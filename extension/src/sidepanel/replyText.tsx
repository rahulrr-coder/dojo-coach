import type { ReactNode } from 'react';

// Splits a coach message into sentences: the first is the finding, the rest are short lines.
export function sentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"'(])/)
    .map((s) => s.trim())
    .filter(Boolean);
}

const LINE_REF = /\b(lines?\s+\d+(?:\s*(?:-|–|to|and)\s*\d+)?)\b/gi;

// "line 4" / "lines 3-5" stand out, so the student's eye goes straight to the spot.
export function withLineRefs(text: string): ReactNode[] {
  return text.split(LINE_REF).map((part, i) =>
    i % 2 === 1 ? (
      <mark key={i} className="line-ref">
        {part}
      </mark>
    ) : (
      part
    ),
  );
}

export function ReplyText({ text, done }: { text: string; done: boolean }) {
  const parts = done ? sentences(text) : [text];
  return (
    <div className="reply-text">
      {parts.map((s, i) => (
        <p key={i} className={i === 0 ? 'reply-lead' : 'reply-line'}>
          {withLineRefs(s)}
        </p>
      ))}
    </div>
  );
}
