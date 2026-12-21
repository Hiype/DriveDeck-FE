import type { VoteDecision } from '../types';

export interface MarketSwipeHistoryEntry<TItem> {
  id: number;
  item: TItem;
  decision: VoteDecision;
}

interface IdentifiedMarketItem {
  id: string;
}

export function appendMarketSwipeHistoryEntry<TItem>(
  history: MarketSwipeHistoryEntry<TItem>[],
  entry: MarketSwipeHistoryEntry<TItem>
): MarketSwipeHistoryEntry<TItem>[] {
  return [...history, entry];
}

export function popMarketSwipeHistoryEntry<TItem>(
  history: MarketSwipeHistoryEntry<TItem>[]
): { history: MarketSwipeHistoryEntry<TItem>[]; entry: MarketSwipeHistoryEntry<TItem> | null } {
  if (history.length === 0) return { history, entry: null };
  return {
    history: history.slice(0, -1),
    entry: history[history.length - 1],
  };
}

export function removeMarketSwipeHistoryEntry<TItem>(
  history: MarketSwipeHistoryEntry<TItem>[],
  id: number
): MarketSwipeHistoryEntry<TItem>[] {
  return history.filter((entry) => entry.id !== id);
}

export function restoreMarketSwipeHistoryEntry<TItem>(
  history: MarketSwipeHistoryEntry<TItem>[],
  entry: MarketSwipeHistoryEntry<TItem>
): MarketSwipeHistoryEntry<TItem>[] {
  return history.some((existing) => existing.id === entry.id)
    ? history
    : appendMarketSwipeHistoryEntry(history, entry);
}

export function removeMarketFeedItem<TItem extends IdentifiedMarketItem>(
  items: TItem[],
  id: string
): TItem[] {
  return items.filter((item) => item.id !== id);
}

export function restoreMarketFeedItem<TItem extends IdentifiedMarketItem>(
  items: TItem[],
  item: TItem
): TItem[] {
  return [item, ...items.filter((existing) => existing.id !== item.id)];
}