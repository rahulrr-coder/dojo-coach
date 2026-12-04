import { describe, expect, it } from 'vitest';
import { sentences, withLineRefs } from '../sidepanel/replyText';

describe('reply formatting', () => {
  it('splits a reply into sentences, the first being the finding', () => {
    const s = sentences('The failure likely comes from the pair check on line 4: it can use the same position twice. Check how the two indices relate before accepting a pair.');
    expect(s).toHaveLength(2);
    expect(s[0]).toMatch(/^The failure/);
  });
  it('keeps decimals and short text whole', () => {
    expect(sentences('Try 2.5 times fewer steps.')).toEqual(['Try 2.5 times fewer steps.']);
  });
  it('marks line references', () => {
    const parts = withLineRefs('Look at line 4 and lines 7-9.');
    const marked = parts.filter((p) => typeof p !== 'string');
    expect(marked).toHaveLength(2);
  });
});
