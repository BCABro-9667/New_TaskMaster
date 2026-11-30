import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canWriteOptionalCookies,
  parseCookieConsent,
  shouldShowCookieBanner,
} from './cookie-consent';
import { toCompactSessionUser } from './client-auth';

test('parseCookieConsent accepts only valid accepted or rejected strings', () => {
  assert.equal(parseCookieConsent('accepted'), 'accepted');
  assert.equal(parseCookieConsent('rejected'), 'rejected');
  assert.equal(parseCookieConsent(null), null);
  assert.equal(parseCookieConsent(undefined), null);
  assert.equal(parseCookieConsent('invalid'), null);
});

test('shouldShowCookieBanner displays only when no consent choice has been made', () => {
  assert.equal(shouldShowCookieBanner(null), true);
  assert.equal(shouldShowCookieBanner('accepted'), false);
  assert.equal(shouldShowCookieBanner('rejected'), false);
});

test('canWriteOptionalCookies allows optional cookies only when accepted', () => {
  assert.equal(canWriteOptionalCookies(null), false);
  assert.equal(canWriteOptionalCookies('rejected'), false);
  assert.equal(canWriteOptionalCookies('accepted'), true);
});

test('toCompactSessionUser strips large image URLs so session cookies stay under 4KB', () => {
  const compact = toCompactSessionUser({
    id: 'u-1',
    name: 'Avdhesh',
    email: 'avdhesh@example.com',
    profileImageUrl: 'data:image/png;base64,' + 'a'.repeat(10000),
    backgroundImageUrl: 'https://example.com/' + 'b'.repeat(500),
    hasPin: true,
  });

  assert.deepEqual(compact, {
    id: 'u-1',
    name: 'Avdhesh',
    email: 'avdhesh@example.com',
    hasPin: true,
  });
});
