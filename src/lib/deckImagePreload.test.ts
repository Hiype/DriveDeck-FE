import test from 'node:test';
import assert from 'node:assert/strict';
import { planDeckImagePreload, type DeckPreloadCard } from './deckImagePreload';

const card = (id: string, count: number): DeckPreloadCard => ({
  id,
  images: Array.from({ length: count }, (_, i) => `https://img.example/${id}/${i}.jpg`),
});

test('top card with fewer than 4 images warms all remaining photos', () => {
  const cards = [card('top', 3), card('b', 5)];
  const plan = planDeckImagePreload({ cards, activePhotoIdx: 1 });

  const topUrls = plan.entries.filter((e) => e.cardId === 'top').map((e) => e.url);
  assert.deepEqual(topUrls, [
    'https://img.example/top/1.jpg',
    'https://img.example/top/2.jpg',
  ]);
  assert.equal(plan.entries[0].active, true);
  assert.equal(plan.entries[0].priority, 'high');
});

test('top card with 4+ images warms only the next 3 photos and wraps no further', () => {
  const cards = [card('top', 10), card('b', 5)];
  const plan = planDeckImagePreload({ cards, activePhotoIdx: 2 });

  const topUrls = plan.entries.filter((e) => e.cardId === 'top').map((e) => e.url);
  assert.deepEqual(topUrls, [
    'https://img.example/top/2.jpg',
    'https://img.example/top/3.jpg',
    'https://img.example/top/4.jpg',
    'https://img.example/top/5.jpg',
  ]);
});

test('top card with 4+ images clamps the ahead window at the end of the list', () => {
  const cards = [card('top', 5), card('b', 2)];
  const plan = planDeckImagePreload({ cards, activePhotoIdx: 4 });

  const topUrls = plan.entries.filter((e) => e.cardId === 'top').map((e) => e.url);
  assert.deepEqual(topUrls, ['https://img.example/top/4.jpg']);
});

test('visible stack warms 2 images per card and lookahead warms 1 image per card', () => {
  const cards = [
    card('top', 8),
    card('second', 6),
    card('third', 6),
    card('look1', 4),
    card('look2', 4),
    card('look3', 4),
    card('beyond', 4),
  ];
  const plan = planDeckImagePreload({ cards, activePhotoIdx: 0 });

  const byCard = (id: string) => plan.entries.filter((e) => e.cardId === id).map((e) => e.url);

  assert.deepEqual(byCard('second'), [
    'https://img.example/second/0.jpg',
    'https://img.example/second/1.jpg',
  ]);
  assert.deepEqual(byCard('third'), [
    'https://img.example/third/0.jpg',
    'https://img.example/third/1.jpg',
  ]);
  assert.deepEqual(byCard('look1'), ['https://img.example/look1/0.jpg']);
  assert.deepEqual(byCard('look2'), ['https://img.example/look2/0.jpg']);
  assert.deepEqual(byCard('look3'), ['https://img.example/look3/0.jpg']);
  assert.deepEqual(byCard('beyond'), []);
});

test('recent cards keep their first 2 images for undo and older ones are dropped', () => {
  const cards = [card('top', 4), card('next', 4)];
  const recentCards = [card('last', 5), card('prev', 5), card('older', 5)];
  const plan = planDeckImagePreload({ cards, recentCards, activePhotoIdx: 0 });

  const byCard = (id: string) => plan.entries.filter((e) => e.cardId === id).map((e) => e.url);

  assert.deepEqual(byCard('last'), [
    'https://img.example/last/0.jpg',
    'https://img.example/last/1.jpg',
  ]);
  assert.deepEqual(byCard('prev'), [
    'https://img.example/prev/0.jpg',
    'https://img.example/prev/1.jpg',
  ]);
  assert.deepEqual(byCard('older'), []);
});

test('releaseUrls reports previously retained urls that fell out of the window', () => {
  const cards = [card('top', 4)];
  const retainedUrls = [
    'https://img.example/top/0.jpg',
    'https://img.example/stale/0.jpg',
  ];
  const plan = planDeckImagePreload({ cards, activePhotoIdx: 0, retainedUrls });

  assert.deepEqual(plan.releaseUrls, ['https://img.example/stale/0.jpg']);
  assert.ok(plan.retainUrls.includes('https://img.example/top/0.jpg'));
});

test('duplicate urls are deduped and upgraded to the highest priority', () => {
  const shared = 'https://img.example/shared.jpg';
  const cards: DeckPreloadCard[] = [
    { id: 'top', images: [shared, 'https://img.example/top/1.jpg'] },
    { id: 'next', images: [shared] },
  ];
  const plan = planDeckImagePreload({ cards, activePhotoIdx: 0 });

  const matches = plan.entries.filter((e) => e.url === shared);
  assert.equal(matches.length, 1);
  assert.equal(matches[0].priority, 'high');
  assert.equal(matches[0].active, true);
  assert.equal(matches[0].cardId, 'top');
});

test('blank urls are skipped', () => {
  const cards: DeckPreloadCard[] = [
    { id: 'top', images: [' ', '', 'https://img.example/top/0.jpg'] },
  ];
  const plan = planDeckImagePreload({ cards, activePhotoIdx: 0 });

  assert.equal(plan.entries.length, 1);
  assert.equal(plan.entries[0].url, 'https://img.example/top/0.jpg');
});

test('card budget drops lookahead first and keeps visible and top windows', () => {
  const cards = [
    card('top', 10),
    card('second', 5),
    card('third', 5),
    card('look1', 5),
    card('look2', 5),
    card('look3', 5),
  ];
  const recentCards = [card('recent', 5)];

  // Full plan: top 4 + second 2 + third 2 + lookahead 3 + recent 2 = 13
  const full = planDeckImagePreload({ cards, recentCards, activePhotoIdx: 0, maxUrls: 100 });
  assert.equal(full.entries.length, 13);
  assert.equal(full.degraded, false);

  // Budget of 10 drops lookahead first and leaves the required windows intact.
  const degraded = planDeckImagePreload({ cards, recentCards, activePhotoIdx: 0, maxUrls: 10 });
  assert.equal(degraded.degraded, true);
  assert.ok(degraded.entries.length <= 10);

  const countFor = (id: string) => degraded.entries.filter((e) => e.cardId === id).length;
  assert.equal(countFor('top'), 4); // active + 3 ahead before ahead degradation
  assert.equal(countFor('second'), 2);
  assert.equal(countFor('third'), 2);
  assert.equal(countFor('recent'), 2);
  assert.equal(countFor('look1'), 0);
  assert.equal(countFor('top'), 4);

  // The active photo is always present.
  assert.equal(degraded.entries[0].active, true);
  assert.equal(degraded.entries[0].url, 'https://img.example/top/0.jpg');
});

test('card budget keeps the documented hard floor under a tiny cap', () => {
  const cards = [card('top', 10), card('second', 5), card('third', 5)];
  const plan = planDeckImagePreload({ cards, activePhotoIdx: 3, maxUrls: 1 });

  assert.equal(plan.degraded, true);
  assert.equal(plan.entries.length, 6);
  assert.equal(plan.entries[0].active, true);
  assert.equal(plan.entries[0].url, 'https://img.example/top/3.jpg');
  assert.equal(plan.entries.filter((entry) => entry.cardId === 'top').length, 4);
  assert.equal(plan.entries.filter((entry) => entry.cardId === 'second').length, 2);
});

test('skips res drawable URLs', () => {
  const plan = planDeckImagePreload({ cards: [
    { id: 'top', images: ['res:drawable/car', 'https://img.example/top.jpg'] },
  ] });
  assert.deepEqual(plan.retainUrls, ['https://img.example/top.jpg']);
});

test('empty deck produces an empty plan and releases everything retained', () => {
  const plan = planDeckImagePreload({
    cards: [],
    retainedUrls: ['https://img.example/a.jpg'],
  });

  assert.deepEqual(plan.entries, []);
  assert.deepEqual(plan.retainUrls, []);
  assert.deepEqual(plan.releaseUrls, ['https://img.example/a.jpg']);
  assert.equal(plan.degraded, false);
});
