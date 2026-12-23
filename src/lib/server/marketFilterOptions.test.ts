import assert from 'node:assert/strict';
import test from 'node:test';
import { buildMarketFilterOptions } from './marketFilterOptions';

test('builds sorted unique makes and make/model pairs while dropping blanks', () => {
  const options = buildMarketFilterOptions({
    sources: [{ slug: 'ss.com', displayName: 'SS.COM', total: '4' }],
    makes: ['Toyota', 'Audi', 'Audi', '', null],
    models: [
      { make: 'Toyota', model: 'Corolla' },
      { make: 'Audi', model: 'A7' },
      { make: 'Audi', model: 'A5' },
      { make: 'Audi', model: 'A5' },
      { make: 'BMW', model: '' },
      { make: '', model: 'X5' },
    ],
    bodyStyles: ['Sedan', 'SUV'],
    drivetrains: ['AWD'],
    colors: ['Black', 'Unspecified'],
    cities: ['Riga'],
  });

  assert.deepEqual(options.sources, [{ slug: 'ss.com', displayName: 'SS.COM', count: 4 }]);
  assert.deepEqual(options.makes, ['Audi', 'Toyota']);
  assert.deepEqual(options.models, [
    { make: 'Audi', model: 'A5' },
    { make: 'Audi', model: 'A7' },
    { make: 'Toyota', model: 'Corolla' },
  ]);
  assert.deepEqual(options.bodyStyles, ['Sedan', 'SUV']);
  assert.deepEqual(options.drivetrains, ['AWD']);
  assert.deepEqual(options.colors, ['Black']);
  assert.deepEqual(options.cities, ['Riga']);
});
