import test from 'node:test';
import assert from 'node:assert/strict';
import type { CarListing, ListingVote } from '../types';
import {
  computeUndoVoteDelta,
  computeVoteDelta,
  extractInviteCode,
  extractSharedUrlFromSearch,
  filterAndSortListings,
  formatPrice,
  resolveAllowedAppView,
  resolveGroupAdminStatus,
  sortLeaderboard,
} from './deckUtils';

const MOCK_CARS: CarListing[] = [
  {
    id: 'car-1',
    groupId: 'grp-1',
    title: '2023 Porsche Taycan Cross Turismo 4S',
    make: 'Porsche',
    model: 'Taycan',
    year: 2023,
    price: 89500,
    currency: 'EUR',
    engineType: 'Electric',
    transmission: 'Automatic',
    mileageKm: 18400,
    color: 'Oak Green',
    fuelConsumption: '21.3 kWh/100km',
    description: 'Clean electric wagon',
    images: [],
    categorizedFeatures: [{ category: 'Performance', items: ['AWD', 'Air Suspension'] }],
    sourceUrl: 'https://finder.porsche.com',
    addedBy: 'u1',
    addedByName: 'Alex',
    voteScore: 2,
    wantCount: 0,
    likeCount: 2,
    passCount: 0,
  },
  {
    id: 'car-2',
    groupId: 'grp-1',
    title: '2022 BMW M340i Touring',
    make: 'BMW',
    model: 'M340i',
    year: 2022,
    price: 54900,
    currency: 'EUR',
    engineType: 'Petrol',
    transmission: 'Automatic',
    mileageKm: 34200,
    color: 'Mineral Grey',
    fuelConsumption: '8.2 L/100km',
    description: 'Inline-6 estate',
    images: [],
    categorizedFeatures: [{ category: 'Comfort', items: ['Harman Kardon'] }],
    sourceUrl: 'https://autoscout24.com',
    addedBy: 'u1',
    addedByName: 'Alex',
    voteScore: 6,
    wantCount: 2,
    likeCount: 0,
    passCount: 0,
  },
  {
    id: 'car-3',
    groupId: 'grp-1',
    title: '2020 Mazda MX-5 RF',
    make: 'Mazda',
    model: 'MX-5',
    year: 2020,
    price: 26500,
    currency: 'EUR',
    engineType: 'Petrol',
    transmission: 'Manual',
    mileageKm: 29000,
    color: 'Soul Red',
    fuelConsumption: '6.6 L/100km',
    description: 'Manual roadster',
    images: [],
    categorizedFeatures: [],
    sourceUrl: '',
    addedBy: 'u2',
    addedByName: 'Sam',
    voteScore: 1,
    wantCount: 0,
    likeCount: 1,
    passCount: 1,
  },
];

test('formatPrice formats currency and falls back gracefully', () => {
  assert.equal(formatPrice(0, 'EUR'), 'Price on request');
  assert.match(formatPrice(89500, '€'), /89,500/);
  assert.match(formatPrice(54900, 'USD'), /\$54,900/);
});

test('extractInviteCode parses URLs and raw codes', () => {
  assert.equal(extractInviteCode('https://drivedeck.app/?invite=DD88K2MN'), 'DD88K2MN');
  assert.equal(extractInviteCode('  dd-99_abc! '), 'dd-99_abc');
  assert.equal(extractInviteCode(''), '');
});

test('extractSharedUrlFromSearch finds URL in shared_url or shared_text', () => {
  assert.equal(
    extractSharedUrlFromSearch('?shared_text=Check+this+car+https://www.mobile.de/ad/123'),
    'https://www.mobile.de/ad/123'
  );
  assert.equal(extractSharedUrlFromSearch('?foo=bar'), '');
});

test('computeVoteDelta handles new vote and vote switches accurately', () => {
  assert.deepEqual(computeVoteDelta('want', undefined), {
    newWeight: 3,
    deltaScore: 3,
    deltaWant: 1,
    deltaLike: 0,
    deltaPass: 0,
  });

  assert.deepEqual(computeVoteDelta('pass', 'want'), {
    newWeight: 0,
    deltaScore: -3,
    deltaWant: -1,
    deltaLike: 0,
    deltaPass: 1,
  });

  assert.deepEqual(computeVoteDelta('like', 'like'), {
    newWeight: 1,
    deltaScore: 0,
    deltaWant: 0,
    deltaLike: 0,
    deltaPass: 0,
  });
});

test('computeUndoVoteDelta reverts each vote decision cleanly', () => {
  assert.deepEqual(computeUndoVoteDelta('want'), {
    deltaScore: -3,
    deltaWant: -1,
    deltaLike: 0,
    deltaPass: 0,
  });
  assert.deepEqual(computeUndoVoteDelta('like'), {
    deltaScore: -1,
    deltaWant: 0,
    deltaLike: -1,
    deltaPass: 0,
  });
  assert.deepEqual(computeUndoVoteDelta('pass'), {
    deltaScore: 0,
    deltaWant: 0,
    deltaLike: 0,
    deltaPass: -1,
  });
});

test('filterAndSortListings keeps starred "want" cars pinned at the top and applies filters', () => {
  const votes: Record<string, ListingVote> = {
    'car-3': {
      id: 'car-3_u1',
      uid: 'u1',
      listingId: 'car-3',
      groupId: 'grp-1',
      decision: 'want',
      weight: 3,
    },
  };

  const allSorted = filterAndSortListings(MOCK_CARS, votes, {}, 'votes');
  assert.equal(allSorted[0].id, 'car-3');
  assert.equal(allSorted[1].id, 'car-2');

  const electricOnly = filterAndSortListings(
    MOCK_CARS,
    votes,
    { engineType: 'Electric' },
    'votes'
  );
  assert.equal(electricOnly.length, 1);
  assert.equal(electricOnly[0].id, 'car-1');

  const manualOnly = filterAndSortListings(
    MOCK_CARS,
    votes,
    { transmission: 'Manual' },
    'price-asc'
  );
  assert.equal(manualOnly.length, 1);
  assert.equal(manualOnly[0].id, 'car-3');

  const searchFeature = filterAndSortListings(
    MOCK_CARS,
    votes,
    { searchQuery: 'harman' },
    'votes'
  );
  assert.equal(searchFeature.length, 1);
  assert.equal(searchFeature[0].id, 'car-2');
});

test('sortLeaderboard respects optimistic want votes', () => {
  const leaders = sortLeaderboard(MOCK_CARS, {}, { 'car-1': 'want' }, 3);
  assert.equal(leaders[0].id, 'car-1');
  assert.equal(leaders[1].id, 'car-2');
});

test('resolveGroupAdminStatus checks authoritative group member role first', () => {
  assert.equal(resolveGroupAdminStatus('admin', 'member'), true);
  assert.equal(resolveGroupAdminStatus('member', 'admin'), false);
  assert.equal(resolveGroupAdminStatus(null, 'admin'), true);
  assert.equal(resolveGroupAdminStatus(undefined, 'member'), false);
  assert.equal(resolveGroupAdminStatus(undefined, undefined), false);
});

test('resolveAllowedAppView restricts listings page to group admins', () => {
  assert.equal(resolveAllowedAppView('listings', true), 'listings');
  assert.equal(resolveAllowedAppView('listings', false), 'swipe');
  assert.equal(resolveAllowedAppView('swipe', false), 'swipe');
  assert.equal(resolveAllowedAppView('profile', false), 'profile');
  assert.equal(resolveAllowedAppView('about', false), 'about');
});
