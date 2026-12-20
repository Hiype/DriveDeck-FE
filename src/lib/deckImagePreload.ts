/**
 * Swipe-deck image preload planning.
 *
 * Pure, framework-free policy used by both the PWA deck and (mirrored) the
 * Android deck. Given the near-term deck window it decides which image URLs to
 * warm and which previously-warmed URLs fall out of the retention window.
 *
 * Policy:
 *  - top card: current photo + next `aheadCount` photos, or *all* remaining
 *    photos when the card has fewer than 4 images
 *  - second/third visible card: first `nextCardCount` photos
 *  - lookahead cards: first photo only
 *  - recently swiped cards (undo window): first `recentImageCount` photos
 *  - everything is capped by `maxUrls`; over budget the plan degrades in a
 *    fixed order and never drops the photo that is currently on screen.
 */

export interface DeckPreloadCard {
  id: string;
  images: string[];
}

export type DeckPreloadPriority = 'high' | 'low';

export interface DeckPreloadEntry {
  url: string;
  cardId: string;
  priority: DeckPreloadPriority;
  /** True for the photo currently displayed on the top card. */
  active: boolean;
}

export interface DeckPreloadPlan {
  entries: DeckPreloadEntry[];
  retainUrls: string[];
  releaseUrls: string[];
  degraded: boolean;
}

export interface DeckPreloadOptions {
  cards: DeckPreloadCard[];
  /** Most-recently-swiped first. Only the first `recentRetainCount` are used. */
  recentCards?: DeckPreloadCard[];
  activePhotoIdx?: number;
  /** URLs currently held by the caller; used to compute `releaseUrls`. */
  retainedUrls?: Iterable<string>;
  visibleCount?: number;
  lookaheadCount?: number;
  aheadCount?: number;
  nextCardCount?: number;
  recentImageCount?: number;
  recentRetainCount?: number;
  maxUrls?: number;
}

interface WindowConfig {
  ahead: number;
  secondCount: number;
  thirdCount: number;
  lookaheadCount: number;
  recentImageCount: number;
  recentRetainCount: number;
}

const DEFAULT_VISIBLE_COUNT = 3;
const DEFAULT_LOOKAHEAD_COUNT = 3;
const DEFAULT_AHEAD_COUNT = 3;
const DEFAULT_NEXT_CARD_COUNT = 2;
const DEFAULT_RECENT_IMAGE_COUNT = 2;
const DEFAULT_RECENT_RETAIN_COUNT = 2;
const DEFAULT_MAX_URLS = 20;

const isUsableUrl = (url: unknown): url is string =>
  typeof url === 'string' && url.trim().length > 0 && !/^res:/i.test(url.trim());

const cleanImages = (images: readonly string[] | undefined): string[] => {
  if (!images || images.length === 0) return [];
  const result: string[] = [];
  for (const url of images) {
    if (isUsableUrl(url)) result.push(url);
  }
  return result;
};

function buildEntries(
  options: DeckPreloadOptions,
  windows: WindowConfig,
  visibleCount: number
): DeckPreloadEntry[] {
  const cards = options.cards ?? [];
  const recentCards = options.recentCards ?? [];
  const activePhotoIdx = options.activePhotoIdx ?? 0;

  const entries: DeckPreloadEntry[] = [];
  const byUrl = new Map<string, DeckPreloadEntry>();

  const push = (url: string, cardId: string, priority: DeckPreloadPriority, active = false) => {
    if (!isUsableUrl(url)) return;
    const existing = byUrl.get(url);
    if (existing) {
      if (priority === 'high') existing.priority = 'high';
      if (active) existing.active = true;
      return;
    }
    const entry: DeckPreloadEntry = { url, cardId, priority, active };
    byUrl.set(url, entry);
    entries.push(entry);
  };

  // 1. Top card: the photo on screen plus the near-term photo window.
  const top = cards[0];
  if (top) {
    const images = cleanImages(top.images);
    if (images.length > 0) {
      const idx = Math.min(Math.max(activePhotoIdx, 0), images.length - 1);
      push(images[idx], top.id, 'high', true);

      // Fewer than 4 photos: warm every remaining photo on the card.
      const stop =
        images.length < 4
          ? images.length
          : Math.min(images.length, idx + 1 + windows.ahead);
      for (let i = idx + 1; i < stop; i += 1) {
        push(images[i], top.id, 'high');
      }
    }
  }

  // 2. Second / third visible card: first photos only.
  if (visibleCount > 1) {
    const second = cards[1];
    if (second) {
      for (const url of cleanImages(second.images).slice(0, windows.secondCount)) {
        push(url, second.id, 'low');
      }
    }
  }
  if (visibleCount > 2) {
    const third = cards[2];
    if (third) {
      for (const url of cleanImages(third.images).slice(0, windows.thirdCount)) {
        push(url, third.id, 'low');
      }
    }
  }

  // 3. Lookahead cards beyond the visible stack: first photo only.
  const lookaheadEnd = visibleCount + windows.lookaheadCount;
  for (let i = visibleCount; i < lookaheadEnd; i += 1) {
    const card = cards[i];
    if (!card) break;
    const first = cleanImages(card.images)[0];
    if (first) push(first, card.id, 'low');
  }

  // 4. Recently swiped cards stay warm so Undo never flashes.
  const recent = recentCards.slice(0, windows.recentRetainCount);
  for (const card of recent) {
    for (const url of cleanImages(card.images).slice(0, windows.recentImageCount)) {
      push(url, card.id, 'low');
    }
  }

  return entries;
}

export function planDeckImagePreload(options: DeckPreloadOptions): DeckPreloadPlan {
  const visibleCount = options.visibleCount ?? DEFAULT_VISIBLE_COUNT;
  const maxUrls = Math.max(1, options.maxUrls ?? DEFAULT_MAX_URLS);
  const retained = new Set(options.retainedUrls ?? []);

  const windows: WindowConfig = {
    ahead: options.aheadCount ?? DEFAULT_AHEAD_COUNT,
    secondCount: visibleCount > 1 ? options.nextCardCount ?? DEFAULT_NEXT_CARD_COUNT : 0,
    thirdCount: visibleCount > 2 ? options.nextCardCount ?? DEFAULT_NEXT_CARD_COUNT : 0,
      lookaheadCount: options.lookaheadCount ?? DEFAULT_LOOKAHEAD_COUNT,
    recentImageCount: options.recentImageCount ?? DEFAULT_RECENT_IMAGE_COUNT,
    recentRetainCount: options.recentRetainCount ?? DEFAULT_RECENT_RETAIN_COUNT,
  };

  // Degradation ladder, applied only while the plan is over budget.
  // The top card's displayed photo is never dropped.
  const degradations: Array<() => void> = [
    () => {
      windows.lookaheadCount = 0;
    },
    () => {
      windows.thirdCount = Math.min(windows.thirdCount, 1);
    },
    () => {
      windows.recentImageCount = 1;
    },
  ];

  let entries = buildEntries(options, windows, visibleCount);
  let degraded = false;

  for (let step = 0; entries.length > maxUrls && step < degradations.length; step += 1) {
    degradations[step]();
    entries = buildEntries(options, windows, visibleCount);
    degraded = true;
  }

  // The documented hard floor is the top card's 3-ahead window plus the
  // second visible card's first two images (when those images exist).
  const topCount = Math.min(
    Math.max(
      0,
      cleanImages(options.cards?.[0]?.images).length -
        Math.min(Math.max(options.activePhotoIdx ?? 0, 0), cleanImages(options.cards?.[0]?.images).length - 1)
    ),
    1 + (options.aheadCount ?? DEFAULT_AHEAD_COUNT)
  );
  const secondCount = Math.min(
    cleanImages(options.cards?.[1]?.images).length,
    options.nextCardCount ?? DEFAULT_NEXT_CARD_COUNT
  );
  const floor = Math.min(topCount + secondCount, entries.length);
  if (entries.length > maxUrls && entries.length > floor) {
    const activeEntry = entries.find((entry) => entry.active);
    const trimmed = entries.slice(0, Math.max(maxUrls, floor));
    if (activeEntry && !trimmed.includes(activeEntry)) {
      trimmed[trimmed.length - 1] = activeEntry;
    }
    entries = trimmed;
    degraded = true;
  }

  const retainUrls = entries.map((entry) => entry.url);
  const retainSet = new Set(retainUrls);
  const releaseUrls: string[] = [];
  for (const url of retained) {
    if (!retainSet.has(url)) releaseUrls.push(url);
  }

  return { entries, retainUrls, releaseUrls, degraded };
}
