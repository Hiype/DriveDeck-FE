import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getConnectedProviderIds,
  isValidEmail,
  mapFirebaseAuthErrorKey,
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
      displayName: '   ',
      email: 'user@example.com',
      password: 'password1',
      confirmPassword: 'password1',
    }),
    'errAuthNameRequired'
  );
  assert.equal(
    validateSignUpFields({
      displayName: 'Alex',
      email: 'bad',
      password: 'password1',
      confirmPassword: 'password1',
    }),
    'errAuthInvalidEmail'
  );
  assert.equal(
    validateSignUpFields({
      displayName: 'Alex',
      email: 'alex@example.com',
      password: '123',
      confirmPassword: '123',
    }),
    'errAuthWeakPassword'
  );
  assert.equal(
    validateSignUpFields({
      displayName: 'Alex',
      email: 'alex@example.com',
      password: 'password1',
      confirmPassword: 'password2',
    }),
    'errAuthPasswordMismatch'
  );
  assert.equal(
    validateSignUpFields({
      displayName: 'Alex',
      email: 'alex@example.com',
      password: 'password1',
      confirmPassword: 'password1',
    }),
    null
  );
});

test('parseAuthActionParams extracts Firebase verifyEmail and resetPassword params', () => {
  assert.deepEqual(parseAuthActionParams('?mode=verifyEmail&oobCode=abc123&lang=en'), {
    mode: 'verifyEmail',
    oobCode: 'abc123',
  });
  assert.deepEqual(parseAuthActionParams('?mode=resetPassword&oobCode=xyz987'), {
    mode: 'resetPassword',
    oobCode: 'xyz987',
  });
  assert.equal(parseAuthActionParams('?mode=verifyEmail'), null);
  assert.equal(parseAuthActionParams('?mode=unknown&oobCode=123'), null);
});

test('mapFirebaseAuthErrorKey maps known Firebase auth codes cleanly', () => {
  assert.equal(mapFirebaseAuthErrorKey({ code: 'auth/email-already-in-use' }), 'errAuthEmailInUse');
  assert.equal(mapFirebaseAuthErrorKey({ code: 'auth/invalid-credential' }), 'errAuthInvalidCredentials');
  assert.equal(mapFirebaseAuthErrorKey({ code: 'auth/operation-not-allowed' }), 'errAuthProviderDisabled');
  assert.equal(mapFirebaseAuthErrorKey({ code: 'auth/account-exists-with-different-credential' }), 'errAuthAccountExistsDiffCred');
  assert.equal(mapFirebaseAuthErrorKey({ code: 'auth/unknown' }), 'errAuthGeneric');
});

test('suggestPasskeyLabel and getConnectedProviderIds produce clean defaults', () => {
  assert.equal(suggestPasskeyLabel('Mozilla/5.0 (Macintosh; Intel Mac OS X)'), 'Mac Touch ID Passkey');
  assert.equal(suggestPasskeyLabel('Mozilla/5.0 (Windows NT 10.0; Win64)'), 'Windows Hello Passkey');
  assert.equal(suggestPasskeyLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)'), 'iPhone Passkey');
  assert.deepEqual(
    getConnectedProviderIds([{ providerId: 'google.com' }, { providerId: 'password' }, { providerId: 'google.com' }]),
    ['google.com', 'password']
  );
});
