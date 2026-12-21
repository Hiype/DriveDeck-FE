import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveAuthSecret } from './authSecret';

test('auth requires a stable configured secret at runtime', () => {
  assert.throws(() => resolveAuthSecret('', false), /BETTER_AUTH_SECRET/);
  assert.throws(() => resolveAuthSecret('too-short', false), /at least 16 characters/);
});

test('auth keeps the configured secret stable and trims whitespace', () => {
  assert.equal(resolveAuthSecret('  stable-auth-secret-with-32-characters  ', false), 'stable-auth-secret-with-32-characters');
});

test('production build can use a temporary secret when none is configured', () => {
  const secret = resolveAuthSecret('', true);
  assert.match(secret, /^[a-f0-9]{64}$/);
});
