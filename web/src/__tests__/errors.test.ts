import { describe, expect, it } from 'vitest';
import { friendlyAuthError, friendlyDataError } from '../lib/errors';

describe('friendlyAuthError', () => {
  it('turns Supabase auth messages into short readable ones', () => {
    expect(friendlyAuthError('Invalid login credentials')).toBe('Wrong email or password.');
    expect(friendlyAuthError('User already registered')).toBe('That email already has an account.');
    expect(friendlyAuthError('Password should be at least 6 characters.')).toBe('Password must be at least 6 characters.');
    expect(friendlyAuthError('Unable to validate email address: invalid format')).toBe('Enter a valid email address.');
    expect(friendlyAuthError('Failed to fetch')).toBe('Could not reach the server. Check your connection.');
    expect(friendlyAuthError('something odd')).toBe('Could not sign in. Try again.');
  });
});

describe('friendlyDataError', () => {
  it('names offline and permission problems', () => {
    expect(friendlyDataError('TypeError: Failed to fetch')).toMatch('Check your connection');
    expect(friendlyDataError('new row violates row-level security policy')).toMatch('Sign out and in again');
    expect(friendlyDataError('boom')).toMatch('Try again');
  });
});
