import { describe, expect, it } from 'vitest';
import { isHackerRankPracticePath, isLeetCodePracticePath, isPracticeUrl, isWorkoutPath, siteForHost } from '../shared/paths';
import { adapterFor, isPracticeUrl as indexIsPracticeUrl } from '../content/sites';
import { siteFromKey } from '../shared/site';

describe('practice pages only (hard rule 7)', () => {
  it('Dojo: workouts yes, belt test and everything else no (rule unchanged)', () => {
    expect(isWorkoutPath('/dojo/workout')).toBe(true);
    expect(isWorkoutPath('/dojo/workout/python')).toBe(true);
    expect(isWorkoutPath('/dojo/workout/java/')).toBe(true);
    expect(isWorkoutPath('/dojo/belt-test')).toBe(false);
    expect(isWorkoutPath('/dojo/beltTest/start')).toBe(false);
    expect(isWorkoutPath('/dojo')).toBe(false);
    expect(isWorkoutPath('/dojo/workouts')).toBe(false);
    expect(isPracticeUrl('https://kalvium.community/dojo/workout/python')).toBe(true);
    expect(isPracticeUrl('https://kalvium.community/dojo/belt-test')).toBe(false);
    expect(isPracticeUrl('https://kalvium.community/dojo')).toBe(false);
  });

  it('LeetCode: /problems/<slug>/ and its tabs yes; contests and everything else no', () => {
    for (const path of [
      '/problems/two-sum',
      '/problems/two-sum/',
      '/problems/two-sum/description/',
      '/problems/two-sum/editorial/',
      '/problems/two-sum/solutions/123/some-title',
      '/problems/two-sum/submissions/',
    ]) {
      expect(isLeetCodePracticePath(path), path).toBe(true);
      expect(isPracticeUrl(`https://leetcode.com${path}`), path).toBe(true);
    }
    for (const path of [
      '/contest/weekly-contest-400/problems/two-sum/',
      '/contest/weekly-contest-400/',
      '/contest/',
      '/problemset/all/',
      '/problems/',
      '/problems/two-sum/unknown-tab/',
      '/explore/',
      '/',
    ]) {
      expect(isLeetCodePracticePath(path), path).toBe(false);
      expect(isPracticeUrl(`https://leetcode.com${path}`), path).toBe(false);
    }
  });

  it('HackerRank: /challenges/<slug>/problem only; contests, tests, assessments and /x/ no', () => {
    expect(isHackerRankPracticePath('/challenges/simple-array-sum/problem')).toBe(true);
    expect(isPracticeUrl('https://www.hackerrank.com/challenges/simple-array-sum/problem?isFullScreen=true')).toBe(true);
    for (const path of [
      '/contests/week-1/challenges/foo/problem',
      '/contests/',
      '/test/abc123/questions/xyz',
      '/tests/abc123/problem',
      '/x/challenges/foo/problem',
      '/challenges/foo/problem/assessment',
      '/challenges/foo-assessment/problem',
      '/challenges/foo/leaderboard',
      '/challenges/foo',
      '/domains/algorithms',
      '/',
    ]) {
      expect(isHackerRankPracticePath(path), path).toBe(false);
      expect(isPracticeUrl(`https://www.hackerrank.com${path}`), path).toBe(false);
    }
  });

  it('a practice path on the wrong host, or a bad URL, is not a practice page', () => {
    expect(isPracticeUrl('https://example.com/problems/two-sum/')).toBe(false);
    expect(isPracticeUrl('https://www.leetcode.com/problems/two-sum/')).toBe(false);
    expect(isPracticeUrl('https://hackerrank.com/challenges/x/problem')).toBe(false);
    expect(isPracticeUrl('http://leetcode.com/problems/two-sum/')).toBe(false);
    expect(isPracticeUrl('not a url')).toBe(false);
    expect(isPracticeUrl(undefined)).toBe(false);
  });
});

describe('adapterFor', () => {
  it('picks the adapter by hostname', () => {
    expect(adapterFor({ hostname: 'kalvium.community' })!.site).toBe('dojo');
    expect(adapterFor({ hostname: 'leetcode.com' })!.site).toBe('leetcode');
    expect(adapterFor({ hostname: 'www.hackerrank.com' })!.site).toBe('hackerrank');
    expect(adapterFor({ hostname: 'example.com' })).toBeNull();
    expect(siteForHost('codeforces.com')).toBeNull();
  });

  it("each adapter's isPracticePage follows the same rules", () => {
    const u = (s: string) => new URL(s);
    const dojo = adapterFor({ hostname: 'kalvium.community' })!;
    expect(dojo.isPracticePage(u('https://kalvium.community/dojo/workout/python'))).toBe(true);
    expect(dojo.isPracticePage(u('https://kalvium.community/dojo/belt-test'))).toBe(false);
    const lc = adapterFor({ hostname: 'leetcode.com' })!;
    expect(lc.isPracticePage(u('https://leetcode.com/problems/two-sum/'))).toBe(true);
    expect(lc.isPracticePage(u('https://leetcode.com/contest/weekly-contest-1/problems/two-sum/'))).toBe(false);
    const hr = adapterFor({ hostname: 'www.hackerrank.com' })!;
    expect(hr.isPracticePage(u('https://www.hackerrank.com/challenges/x/problem'))).toBe(true);
    expect(hr.isPracticePage(u('https://www.hackerrank.com/contests/c/challenges/x/problem'))).toBe(false);
    expect(hr.isPracticePage(u('https://www.hackerrank.com/test/abc'))).toBe(false);
  });

  it('the sites/index re-export is the same rule', () => {
    expect(indexIsPracticeUrl('https://leetcode.com/contest/x/')).toBe(false);
    expect(indexIsPracticeUrl('https://leetcode.com/problems/x/')).toBe(true);
  });
});

describe('storage keys are prefixed by site', () => {
  it('a challenge key reads back to its site', () => {
    expect(siteFromKey('dojo:df584736')).toBe('dojo');
    expect(siteFromKey('leetcode:two-sum')).toBe('leetcode');
    expect(siteFromKey('hackerrank:simple-array-sum')).toBe('hackerrank');
    expect(siteFromKey('df584736')).toBe('dojo'); // pre-v3
  });
});
