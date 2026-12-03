import { describe, expect, it } from 'vitest';
import { startOverKeys } from '../shared/startOver';

describe('start over', () => {
  it('clears every key saved for one problem, and only that problem', () => {
    expect(startOverKeys('abc').sort()).toEqual(
      [
        'dc:challenge:abc',
        'dc:thread:abc',
        'dc:solved:abc',
        'dc:resolve:abc',
        'dc:try2:abc:python',
        'dc:try2:abc:cpp',
        'dc:try2:abc:java',
        'dc:try2:abc:javascript',
      ].sort(),
    );
  });
});
