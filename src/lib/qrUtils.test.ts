import assert from 'node:assert/strict';
import test from 'node:test';
import { computeScaledQrDimensions, decodeQrFromRgba } from './qrUtils';

test('computeScaledQrDimensions keeps smaller images unchanged', () => {
  assert.deepEqual(computeScaledQrDimensions(640, 480, 1200), { width: 640, height: 480 });
  assert.deepEqual(computeScaledQrDimensions(1200, 900, 1200), { width: 1200, height: 900 });
});

test('computeScaledQrDimensions scales down large images preserving aspect ratio', () => {
  assert.deepEqual(computeScaledQrDimensions(2400, 1200, 1200), { width: 1200, height: 600 });
  assert.deepEqual(computeScaledQrDimensions(1500, 3000, 1200), { width: 600, height: 1200 });
});

test('computeScaledQrDimensions handles invalid or zero dimensions safely', () => {
  assert.deepEqual(computeScaledQrDimensions(0, 500), { width: 0, height: 0 });
  assert.deepEqual(computeScaledQrDimensions(-10, 200), { width: 0, height: 0 });
  assert.deepEqual(computeScaledQrDimensions(Number.NaN, 200), { width: 0, height: 0 });
});

test('decodeQrFromRgba validates buffer size and trims decoded payload', () => {
  const validBuffer = new Uint8ClampedArray(4 * 4 * 4);
  assert.equal(decodeQrFromRgba(new Uint8ClampedArray(4), 4, 4), null);

  const decoded = decodeQrFromRgba(validBuffer, 4, 4, (() => ({
    data: '  https://drivedeck.app/?invite=DD7K9P2M  ',
  })) as never);
  assert.equal(decoded, 'https://drivedeck.app/?invite=DD7K9P2M');

  const emptyResult = decodeQrFromRgba(validBuffer, 4, 4, (() => null) as never);
  assert.equal(emptyResult, null);
});
