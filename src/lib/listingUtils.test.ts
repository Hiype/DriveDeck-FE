import test from 'node:test';
import assert from 'node:assert/strict';
import type { CarListing } from '../types';
import {
  applyEditedDraftToListing,
  clampListingPayload,
  createEditableDraftFromListing,
} from './listingUtils';

const SAMPLE_CAR: CarListing = {
  id: 'lst-100',
  groupId: 'grp-1',
  title: '2021 Audi RS5 Sportback',
  make: 'Audi',
  model: 'RS5 Sportback',
  year: 2021,
  price: 63800,
  currency: 'EUR',
  engineType: 'Petrol',
  transmission: 'Automatic',
  mileageKm: 41500,
  color: 'Mythos Black',
  fuelConsumption: '9.4 L/100km',
  description: 'Stealth wrap',
  images: ['https://example.com/1.jpg', 'https://example.com/2.jpg'],
  categorizedFeatures: [
    { category: 'Performance', items: ['Quattro', 'Ceramic Brakes'] },
  ],
  sourceUrl: 'https://www.autotrader.co.uk/car/123',
  addedBy: 'member-uid',
  addedByName: 'Sam',
  voteScore: 7,
  wantCount: 2,
  likeCount: 1,
  passCount: 0,
};

test('createEditableDraftFromListing clones arrays cleanly without mutating original listing', () => {
  const draft = createEditableDraftFromListing(SAMPLE_CAR);
  draft.images.push('https://example.com/3.jpg');
  draft.categorizedFeatures[0].items.push('Sport Exhaust');

  assert.equal(SAMPLE_CAR.images.length, 2);
  assert.equal(SAMPLE_CAR.categorizedFeatures[0].items.length, 2);
});

test('applyEditedDraftToListing updates all vehicle fields while preserving votes and creator', () => {
  const draft = createEditableDraftFromListing(SAMPLE_CAR);
  draft.title = '2021 Audi RS5 Competition';
  draft.make = 'Audi';
  draft.model = 'RS5 Competition';
  draft.price = 59900;
  draft.currency = 'USD';
  draft.year = 2022;
  draft.engineType = 'Hybrid';
  draft.transmission = 'Manual';
  draft.mileageKm = 42100;
  draft.color = 'Nardo Grey';
  draft.fuelConsumption = '8.9 L/100km';
  draft.description = 'Updated price and full inspection report.';
  draft.sourceUrl = '';
  draft.images = ['https://example.com/2.jpg'];
  draft.categorizedFeatures = [
    { category: 'Safety', items: ['Matrix LED', '360 Camera'] },
  ];

  const updated = applyEditedDraftToListing(SAMPLE_CAR, draft);
  assert.equal(updated.id, 'lst-100');
  assert.equal(updated.addedBy, 'member-uid');
  assert.equal(updated.addedByName, 'Sam');
  assert.equal(updated.voteScore, 7);
  assert.equal(updated.wantCount, 2);
  assert.equal(updated.title, '2021 Audi RS5 Competition');
  assert.equal(updated.currency, 'USD');
  assert.equal(updated.transmission, 'Manual');
  assert.equal(updated.sourceUrl, '');
  assert.deepEqual(updated.images, ['https://example.com/2.jpg']);
  assert.deepEqual(updated.categorizedFeatures, [
    { category: 'Safety', items: ['Matrix LED', '360 Camera'] },
  ]);
});

test('clampListingPayload enforces bounds and cleans empty categories', () => {
  const clamped = clampListingPayload({
    title: '   ',
    make: ' BMW ',
    model: ' M3 ',
    year: 2050,
    price: -500,
    currency: ' ',
    engineType: 'Electric',
    transmission: 'Manual',
    mileageKm: 99999999,
    color: '',
    fuelConsumption: '',
    description: '  Test  ',
    images: ['', '  https://example.com/a.jpg  '],
    categorizedFeatures: [
      { category: 'Empty', items: ['   '] },
      { category: ' Comfort ', items: [' Heated Seats ', ''] },
    ],
    sourceUrl: '  https://mobile.de/123  ',
  });

  assert.equal(clamped.title, 'Untitled Vehicle');
  assert.equal(clamped.make, 'BMW');
  assert.equal(clamped.model, 'M3');
  assert.equal(clamped.year, 2035);
  assert.equal(clamped.price, 0);
  assert.equal(clamped.currency, 'EUR');
  assert.equal(clamped.mileageKm, 5000000);
  assert.equal(clamped.color, 'Unspecified');
  assert.equal(clamped.fuelConsumption, 'Not listed');
  assert.deepEqual(clamped.images, ['https://example.com/a.jpg']);
  assert.deepEqual(clamped.categorizedFeatures, [
    { category: 'Comfort', items: ['Heated Seats'] },
  ]);
  assert.equal(clamped.sourceUrl, 'https://mobile.de/123');
});

test('clampListingPayload preserves long titles, descriptions, images, and feature lists without caps', () => {
  const longTitle = 'T'.repeat(500);
  const longDescription = 'D'.repeat(12_000);
  const images = Array.from({ length: 40 }, (_, i) => `https://example.com/${i + 1}.jpg`);
  const features = Array.from({ length: 60 }, (_, i) => `Feature ${i + 1}`);

  const clamped = clampListingPayload({
    title: longTitle,
    make: 'Audi',
    model: 'RS6',
    year: 2022,
    price: 85000,
    currency: 'EUR',
    engineType: 'Petrol',
    transmission: 'Automatic',
    mileageKm: 12000,
    color: 'Grey',
    fuelConsumption: '11.5 L/100km',
    description: longDescription,
    images,
    categorizedFeatures: [{ category: 'Equipment', items: features }],
    sourceUrl: `https://example.com/${'a'.repeat(3000)}`,
  });

  assert.equal(clamped.title, longTitle);
  assert.equal(clamped.description, longDescription);
  assert.deepEqual(clamped.images, images);
  assert.equal(clamped.categorizedFeatures[0].items.length, 60);
  assert.equal(clamped.categorizedFeatures[0].items[59], 'Feature 60');
  assert.equal(clamped.sourceUrl.length, 3020);
});
