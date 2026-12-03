import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isExplicitLogoutMarked,
  parseStoredSessionUser,
  shouldRestoreSession,
  toCompactSessionUser,
} from './session-helpers';

test('parseStoredSessionUser parses JSON string and object payloads safely', () => {
  const fromJson = parseStoredSessionUser(
    JSON.stringify({ id: 'u-1', email: 'alex@example.com', name: 'Alex', hasPin: true })
  );
  assert.deepEqual(fromJson, {
    id: 'u-1',
    email: 'alex@example.com',
    name: 'Alex',
    profileImageUrl: undefined,
    backgroundImageUrl: undefined,
    hasPin: true,
  });

  const fromObject = parseStoredSessionUser({ id: 'u-2', email: 'sam@example.com' });
  assert.equal(fromObject?.id, 'u-2');
  assert.equal(fromObject?.hasPin, false);
});

test('parseStoredSessionUser rejects malformed or incomplete session objects', () => {
  assert.equal(parseStoredSessionUser(null), null);
  assert.equal(parseStoredSessionUser('{broken'), null);
  assert.equal(parseStoredSessionUser({ id: '', email: 'a@b.com' }), null);
  assert.equal(parseStoredSessionUser({ id: 'u-1' }), null);
});

test('toCompactSessionUser omits large optional profile images for cookie limits', () => {
  const compact = toCompactSessionUser({
    id: 'u-3',
    email: 'pat@example.com',
    name: 'Pat',
    profileImageUrl: 'data:image/png;base64,huge',
    backgroundImageUrl: 'https://example.com/bg.png',
    hasPin: true,
  });
  assert.deepEqual(compact, {
    id: 'u-3',
    email: 'pat@example.com',
    name: 'Pat',
    hasPin: true,
  });
});

test('explicit logout flag controls session auto-restoration', () => {
  assert.equal(isExplicitLogoutMarked('1'), true);
  assert.equal(isExplicitLogoutMarked('true'), true);
  assert.equal(isExplicitLogoutMarked(null), false);
  assert.equal(shouldRestoreSession(false), true);
  assert.equal(shouldRestoreSession(true), false);
});
