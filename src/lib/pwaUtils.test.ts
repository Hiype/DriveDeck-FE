import test from 'node:test';
import assert from 'node:assert/strict';
import { detectInstallPlatform } from './pwaUtils';

test('detectInstallPlatform identifies iPhone, iPad, and iPadOS desktop-mode Safari', () => {
  assert.equal(
    detectInstallPlatform(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
      5
    ),
    'ios'
  );
  assert.equal(
    detectInstallPlatform(
      'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15',
      5
    ),
    'ios'
  );
  assert.equal(
    detectInstallPlatform(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15',
      5
    ),
    'ios'
  );
});

test('detectInstallPlatform identifies Android devices', () => {
  assert.equal(
    detectInstallPlatform(
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/124.0.0.0 Mobile Safari/537.36',
      5
    ),
    'android'
  );
});

test('detectInstallPlatform identifies macOS desktop browsers', () => {
  assert.equal(
    detectInstallPlatform(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36',
      0
    ),
    'mac'
  );
});

test('detectInstallPlatform falls back to windows for Windows, Linux, and empty user agents', () => {
  assert.equal(
    detectInstallPlatform(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36',
      0
    ),
    'windows'
  );
  assert.equal(
    detectInstallPlatform(
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36',
      0
    ),
    'windows'
  );
  assert.equal(detectInstallPlatform('', 0), 'windows');
});
