import { useEffect, useRef } from 'react';
import {
  type DeckPreloadCard,
  type DeckPreloadEntry,
  planDeckImagePreload,
} from '../lib/deckImagePreload';

interface UseDeckImagePreloadOptions {
  cards: DeckPreloadCard[];
  /** Most-recently-swiped first (undo window). */
  recentCards?: DeckPreloadCard[];
  activePhotoIdx?: number;
  enabled?: boolean;
  /** Browsers cap parallel connections anyway; keep the queue small. */
  maxConcurrent?: number;
}

/**
 * Warms swipe-deck images according to `planDeckImagePreload` and keeps a
 * bounded set of decoded `HTMLImageElement`s alive for the retention window.
 *
 * Images outside the window are released so mobile browsers can reclaim the
 * decoded bitmaps; the browser HTTP cache still holds the bytes.
 */
export function useDeckImagePreload({
  cards,
  recentCards = [],
  activePhotoIdx = 0,
  enabled = true,
  maxConcurrent = 3,
}: UseDeckImagePreloadOptions): void {
  const retainedRef = useRef<Set<string>>(new Set());
  const imagesRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const queueRef = useRef<DeckPreloadEntry[]>([]);
  const inFlightRef = useRef(0);
  const disposedRef = useRef(false);

  useEffect(() => {
    disposedRef.current = false;
    return () => {
      disposedRef.current = true;
      queueRef.current = [];
      inFlightRef.current = 0;
      retainedRef.current.clear();
      imagesRef.current.clear();
    };
  }, []);

  useEffect(() => {
    if (!enabled) {
      queueRef.current = [];
      retainedRef.current.clear();
      imagesRef.current.clear();
      return;
    }

    const plan = planDeckImagePreload({
      cards,
      recentCards,
      activePhotoIdx,
      retainedUrls: retainedRef.current,
    });

    const retain = new Set(plan.retainUrls);
    retainedRef.current = retain;

    // Drop decoded references that left the retention window.
    for (const url of Array.from(imagesRef.current.keys())) {
      if (!retain.has(url)) imagesRef.current.delete(url);
    }

    // Drop queued work that is no longer wanted.
    queueRef.current = queueRef.current.filter(
      (entry) => retain.has(entry.url) && !imagesRef.current.has(entry.url)
    );

    const queued = new Set(queueRef.current.map((entry) => entry.url));
    for (const entry of plan.entries) {
      if (imagesRef.current.has(entry.url) || queued.has(entry.url)) continue;
      queueRef.current.push(entry);
      queued.add(entry.url);
    }

    // Active photo first, then high priority, then deck order.
    queueRef.current.sort((a, b) => {
      if (a.active !== b.active) return a.active ? -1 : 1;
      if (a.priority !== b.priority) return a.priority === 'high' ? -1 : 1;
      return 0;
    });

    const pump = () => {
      if (disposedRef.current) return;
      while (inFlightRef.current < maxConcurrent && queueRef.current.length > 0) {
        const entry = queueRef.current.shift();
        if (!entry) break;
        if (imagesRef.current.has(entry.url)) continue;
        if (!retainedRef.current.has(entry.url)) continue;

        inFlightRef.current += 1;
        const img = new Image();
        img.decoding = 'async';
        img.referrerPolicy = 'no-referrer';
        // `fetchPriority` is not in every TS DOM lib yet.
        (img as HTMLImageElement & { fetchPriority?: string }).fetchPriority =
          entry.priority === 'high' ? 'high' : 'low';

        const settle = () => {
          inFlightRef.current = Math.max(0, inFlightRef.current - 1);
          pump();
        };

        img.onload = () => {
          if (disposedRef.current || !retainedRef.current.has(entry.url)) {
            settle();
            return;
          }
          const finish = () => {
            if (!disposedRef.current && retainedRef.current.has(entry.url)) {
              imagesRef.current.set(entry.url, img);
            }
            settle();
          };
          if (typeof img.decode === 'function') {
            img.decode().then(finish, finish);
          } else {
            finish();
          }
        };
        img.onerror = settle;
        img.src = entry.url;
      }
    };

    pump();
  }, [cards, recentCards, activePhotoIdx, enabled, maxConcurrent]);
}
