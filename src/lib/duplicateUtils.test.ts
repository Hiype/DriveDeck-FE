import test from 'node:test';
import assert from 'node:assert/strict';
import type { CarListing } from '../types';
import {
  findDuplicateByUrl,
  findDuplicateListing,
  normalizeListingUrl,
} from './duplicateUtils';

const EXISTING_CARS: CarListing[] = [
  {
    id: 'lst-1',
    groupId: 'grp-1',
    title: '2022 BMW M340i xDrive Touring',
    make: 'BMW',
    model: 'M340i xDrive Touring',
    year: 2022,
    price: 54900,
    currency: 'EUR',
    engineType: 'Petrol',
    transmission: 'Automatic',
    mileageKm: 34200,
    color: 'Mineral Grey',
    fuelConsumption: '8.2 L/100km',
    description: 'Clean touring',
    images: [],
    categorizedFeatures: [],
    sourceUrl: 'https://www.autoscout24.com/offers/bmw-m340i-touring-987654?utm_source=share',
    addedBy: 'u1',
    addedByName: 'Alex',
    voteScore: 4,
    wantCount: 1,
    likeCount: 1,
    passCount: 0,
  },
  {
    id: 'lst-2',
    groupId: 'grp-1',
    title: '2023 Porsche Taycan Cross Turismo 4S',
    make: 'Porsche',
    model: 'Taycan Cross Turismo 4S',
    year: 2023,
    price: 89500,
    currency: 'EUR',
    engineType: 'Electric',
    transmission: 'Automatic',
    mileageKm: 18400,
    color: 'Oak Green',
    fuelConsumption: '21.3 kWh/100km',
    description: 'Clean EV',
    images: [],
    categorizedFeatures: [],
    sourceUrl: 'https://finder.porsche.com',
    addedBy: 'u2',
    addedByName: 'Sam',
    voteScore: 2,
    wantCount: 0,
    likeCount: 2,
    passCount: 0,
  },
];

test('normalizeListingUrl strips www/m prefixes, trailing slashes, hashes, and tracking params', () => {
  assert.equal(
    normalizeListingUrl('https://www.autoscout24.com/offers/bmw-123/?utm_source=whatsapp&utm_medium=app#gallery'),
    'autoscout24.com/offers/bmw-123'
  );
  assert.equal(
    normalizeListingUrl('http://m.mobile.de/fahrzeuge/details.html?id=445566&fbclid=xyz123'),
    'mobile.de/fahrzeuge/details.html?id=445566'
  );
  assert.equal(
    normalizeListingUrl('autoscout24.com/offers/bmw-123'),
    'autoscout24.com/offers/bmw-123'
  );
  assert.equal(normalizeListingUrl('   '), '');
});

test('findDuplicateByUrl matches equivalent URLs without false positives on same domain different path', () => {
  const match = findDuplicateByUrl(
    'http://m.autoscout24.com/offers/bmw-m340i-touring-987654/#specs',
    EXISTING_CARS
  );
  assert.equal(match?.id, 'lst-1');

  const otherListingOnSameSite = findDuplicateByUrl(
    'https://finder.porsche.com/de/de-DE/details/taycan-999999',
    EXISTING_CARS
  );
  assert.equal(otherListingOnSameSite, null);
});

test('findDuplicateListing detects exact-url duplicates and likely-same-car cross-site duplicates', () => {
  const exactMatch = findDuplicateListing(
    {
      title: 'Any Title',
      make: '',
      model: '',
      year: 2022,
      price: 50000,
      mileageKm: 10000,
      engineType: 'Petrol',
      transmission: 'Automatic',
      sourceUrl: 'https://autoscout24.com/offers/bmw-m340i-touring-987654',
    },
    EXISTING_CARS
  );
  assert.equal(exactMatch?.matchType, 'exact-url');
  assert.equal(exactMatch?.listing.id, 'lst-1');

  const crossSiteMatch = findDuplicateListing(
    {
      title: '2022 BMW M340i Touring',
      make: 'BMW',
      model: 'M340i Touring',
      year: 2022,
      price: 54900,
      mileageKm: 34500,
      engineType: 'Petrol',
      transmission: 'Automatic',
      sourceUrl: 'https://www.mobile.de/fahrzeuge/details.html?id=999999',
    },
    EXISTING_CARS
  );
  assert.equal(crossSiteMatch?.matchType, 'likely-same-car');
  assert.equal(crossSiteMatch?.listing.id, 'lst-1');
});

test('findDuplicateListing ignores genuinely different cars of the same make and model', () => {
  const differentCar = findDuplicateListing(
    {
      title: '2022 BMW M340i xDrive Touring',
      make: 'BMW',
      model: 'M340i xDrive Touring',
      year: 2022,
      price: 46500,
      mileageKm: 79000,
      engineType: 'Petrol',
      transmission: 'Automatic',
      sourceUrl: 'https://www.mobile.de/fahrzeuge/details.html?id=111222',
    },
    EXISTING_CARS
  );
  assert.equal(differentCar, null);
});
