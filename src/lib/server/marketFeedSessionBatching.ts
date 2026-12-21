export const MARKET_FEED_SESSION_ITEM_INSERT_BATCH_SIZE = 10_000;

export function chunkMarketFeedSessionItems<T>(items: readonly T[]): T[][] {
  const batches: T[][] = [];
  for (let offset = 0; offset < items.length; offset += MARKET_FEED_SESSION_ITEM_INSERT_BATCH_SIZE) {
    batches.push(items.slice(offset, offset + MARKET_FEED_SESSION_ITEM_INSERT_BATCH_SIZE));
  }
  return batches;
}