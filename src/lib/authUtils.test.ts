import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getConnectedProviderIds,
  isValidEmail,
  mapAuthErrorKey,
  parseAuthActionParams,
  suggestPasskeyLabel,
  validatePassword,
  validateSignUpFields,
} from './authUtils';

test('isValidEmail checks common valid and invalid formats', () => {
  assert.equal(isValidEmail('driver@drivedeck.app'), true);
  assert.equal(isValidEmail('  alex.smith+cars@example.co.uk '), true);
  assert.equal(isValidEmail('invalid-email'), false);
  assert.equal(isValidEmail('user@domain'), false);
  assert.equal(isValidEmail('a@b'), false);
});

test('validatePassword enforces minimum 6 characters', () => {
  assert.equal(validatePassword('12345'), 'too_short');
  assert.equal(validatePassword('123456'), 'ok');
});

test('validateSignUpFields returns specific error keys', () => {
  assert.equal(
    validateSignUpFields({
      username: '   ',
      email: 'user@example.com',
      password: 'password1',
      confirmPassword: 'password1',
    }),
    'errAuthUsernameRequired'
  );
  assert.equal(
    validateSignUpFields({
      username: 'driver42',
      email: 'bad',
      password: 'password1',
      confirmPassword: 'password1',
    }),
    'errAuthInvalidEmail'
  );
  assert.equal(
    validateSignUpFields({
      username: 'driver42',
      email: 'alex@example.com',
      password: '123',
      confirmPassword: '123',
    }),
    'errAuthWeakPassword'
  );
  assert.equal(
    validateSignUpFields({
      username: 'driver42',
      email: 'alex@example.com',
      password: 'password1',
      confirmPassword: 'password2',
    }),
    'errAuthPasswordMismatch'
  );
  assert.equal(
    validateSignUpFields({
      username: 'driver42',
      email: 'alex@example.com',
      password: 'password1',
      confirmPassword: 'password1',
    }),
    null
  );
});

test('parseAuthActionParams extracts verifyEmail and resetPassword tokens', () => {
  assert.deepEqual(parseAuthActionParams('?mode=verifyEmail&token=abc123&lang=en'), {
    mode: 'verifyEmail',
    token: 'abc123',
  });
  assert.deepEqual(parseAuthActionParams('?mode=resetPassword&token=xyz987'), {
    mode: 'resetPassword',
    token: 'xyz987',
  });
  assert.equal(parseAuthActionParams('?mode=verifyEmail'), null);
  assert.equal(parseAuthActionParams('?mode=unknown&token=123'), null);
});

test('mapAuthErrorKey maps Better Auth codes and HTTP statuses cleanly', () => {
  assert.equal(mapAuthErrorKey({ code: 'USER_ALREADY_EXISTS' }), 'errAuthEmailInUse');
  assert.equal(mapAuthErrorKey({ code: 'INVALID_EMAIL_OR_PASSWORD' }), 'errAuthInvalidCredentials');
  assert.equal(mapAuthErrorKey({ code: 'PROVIDER_NOT_FOUND' }), 'errAuthProviderDisabled');
  assert.equal(mapAuthErrorKey({ status: 429 }), 'errAuthTooManyRequests');
  assert.equal(mapAuthErrorKey({ code: 'INVALID_TOKEN' }), 'errAuthInvalidActionCode');
  assert.equal(mapAuthErrorKey({ code: 'UNKNOWN_CODE' }), 'errAuthGeneric');
});

test('suggestPasskeyLabel and getConnectedProviderIds produce clean defaults', () => {
  assert.equal(suggestPasskeyLabel('Mozilla/5.0 (Macintosh; Intel Mac OS X)'), 'Mac Touch ID Passkey');
  assert.equal(suggestPasskeyLabel('Mozilla/5.0 (Windows NT 10.0; Win64)'), 'Windows Hello Passkey');
  assert.equal(suggestPasskeyLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)'), 'iPhone Passkey');
  assert.deepEqual(getConnectedProviderIds(['google.com', 'password', 'google.com']), [
    'google.com',
    'password',
  ]);
});
