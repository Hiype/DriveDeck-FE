import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchMarketFeed, filtersToQueryString } from './marketApi';

test('filtersToQueryString trims text values and serializes market filter criteria', () => {
  const params = new URLSearchParams(
    filtersToQueryString({
      query: '  BMW X5  ',
      sources: ['ss', 'auto24'],
      makes: ['BMW', 'Audi'],
      priceMin: 12000,
      yearMax: 2022,
      engineTypes: ['Electric', 'Hybrid'],
      transmissions: ['Automatic'],
      hasTaValid: true,
      onlyPriceDrops: true,
      hasVin: true,
      featuresQuery: '  panoramic roof  ',
      postedWithinDays: 30,
    })
  );

  assert.equal(params.get('q'), 'BMW X5');
  assert.equal(params.get('sources'), 'ss,auto24');
  assert.equal(params.get('makes'), 'BMW,Audi');
  assert.equal(params.get('priceMin'), '12000');
  assert.equal(params.get('yearMax'), '2022');
  assert.equal(params.get('engineTypes'), 'Electric,Hybrid');
  assert.equal(params.get('transmissions'), 'Automatic');
  assert.equal(params.get('hasTaValid'), 'true');
  assert.equal(params.get('onlyPriceDrops'), 'true');
  assert.equal(params.get('hasVin'), 'true');
  assert.equal(params.get('featuresQuery'), 'panoramic roof');
  assert.equal(params.get('postedWithinDays'), '30');
});

test('filtersToQueryString leaves an empty filter set empty', () => {
  assert.equal(filtersToQueryString({}), '');
  assert.equal(filtersToQueryString({ query: ' ', makes: [], hasVin: false }), '');
});

test('filtersToQueryString serializes make/model vehicle selections', () => {
  const params = new URLSearchParams(
    filtersToQueryString({
      vehicleSelections: [
        { make: ' Audi ', model: ' A5 ' },
        { make: 'Audi', model: 'A7' },
        { make: 'Toyota' },
      ],
    })
  );

  assert.deepEqual(JSON.parse(params.get('vehicleSelections') || '[]'), [
    { make: 'Audi', model: 'A5' },
    { make: 'Audi', model: 'A7' },
    { make: 'Toyota' },
  ]);
});

test('fetchMarketFeed forwards the opaque cursor, limit, filters, and server session', async () => {
  const originalFetch = globalThis.fetch;
  let requestUrl = '';
  globalThis.fetch = async (input) => {
    requestUrl = String(input);
    return new Response(
      JSON.stringify({
        items: [],
        totalRemaining: 0,
        nextCursor: null,
        sessionId: 'server-session',
        algorithmVersion: 'ranker-v1',
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  };

  try {
    const response = await fetchMarketFeed({
      cursor: 'opaque:cursor/next',
      limit: 30,
      filters: { query: '  Tesla  ' },
    });
    const url = new URL(requestUrl, 'http://localhost');

    assert.equal(url.pathname, '/api/market/feed');
    assert.equal(url.searchParams.get('cursor'), 'opaque:cursor/next');
    assert.equal(url.searchParams.get('limit'), '30');
    assert.equal(url.searchParams.get('q'), 'Tesla');
    assert.equal(response.sessionId, 'server-session');
    assert.equal(response.algorithmVersion, 'ranker-v1');
  } finally {
    globalThis.fetch = originalFetch;
  }
});