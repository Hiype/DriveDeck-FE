import assert from 'node:assert/strict';
import test from 'node:test';
import { and } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import {
  buildMarketFilterConditions,
  hasActiveMetricFilters,
  parseMarketFiltersFromSearchParams,
} from './marketQueries';

const dialect = new PgDialect();

function compileFilters(filters: Parameters<typeof buildMarketFilterConditions>[0]) {
  const conditions = buildMarketFilterConditions(filters);
  return dialect.sqlToQuery(and(...conditions)!);
}

test('parses vehicle selections and keeps legacy make/model parameters working', () => {
  const params = new URLSearchParams();
  params.set('makes', 'Audi,Toyota');
  params.set('model', 'A5');
  params.set(
    'vehicleSelections',
    JSON.stringify([
      { make: 'Audi', model: 'A5' },
      { make: 'Audi', model: 'A7' },
      { make: 'Toyota' },
    ]),
  );

  const filters = parseMarketFiltersFromSearchParams(params);

  assert.deepEqual(filters.vehicleSelections, [
    { make: 'Audi', model: 'A5' },
    { make: 'Audi', model: 'A7' },
    { make: 'Toyota' },
  ]);
  assert.deepEqual(filters.makes, ['Audi', 'Toyota']);
  assert.equal(filters.model, 'A5');

  const legacy = parseMarketFiltersFromSearchParams(new URLSearchParams('makes=Audi&model=A5'));
  assert.deepEqual(legacy.makes, ['Audi']);
  assert.equal(legacy.model, 'A5');
  assert.equal(legacy.vehicleSelections, undefined);
});

test('vehicle selections OR makes/models together and AND with other filters', () => {
  const query = compileFilters({
    vehicleSelections: [
      { make: 'Audi', model: 'A5' },
      { make: 'Audi', model: 'A7' },
      { make: 'Toyota' },
    ],
    priceMax: 20_000,
    engineTypes: ['Petrol'],
  });

  assert.deepEqual(query.params, [
    true,
    'Audi',
    '%A5%',
    'Audi',
    '%A7%',
    'Toyota',
    20_000,
    'Petrol',
  ]);
  assert.match(
    query.sql,
    /"market_listings"\."make" = \$\d+ and "market_listings"\."model" ilike \$\d+/,
  );
  assert.match(query.sql, / or /);
  assert.match(query.sql, /"market_listings"\."price_eur" <= \$\d+/);
  assert.match(query.sql, /"market_listings"\."engine_type" in/);
});

test('model-only selections match across all makes', () => {
  const query = compileFilters({
    vehicleSelections: [{ model: 'A5' }],
  });

  assert.deepEqual(query.params, [true, '%A5%']);
  assert.match(query.sql, /"market_listings"\."model" ilike \$\d+/);
  assert.equal(hasActiveMetricFilters({ vehicleSelections: [{ make: 'Toyota' }] }), true);
});

test('legacy makes and model remain compatible', () => {
  const query = compileFilters({ makes: ['Audi'], model: 'A5' });

  assert.deepEqual(query.params, [true, 'Audi', '%A5%']);
  assert.match(query.sql, /"market_listings"\."make" in \(\$\d+\)/);
  assert.match(query.sql, /"market_listings"\."model" ilike \$\d+/);
});
