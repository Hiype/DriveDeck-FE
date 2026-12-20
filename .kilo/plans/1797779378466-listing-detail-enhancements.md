# Plan: Listing detail enhancements (price graph, ss.com created date, views, like/want counts)

## Goal
On every listing detail surface (web `CarDetailModal` for group listings, web `AllCarsView` detail panel for market/All-cars listings, and Android `CarDetailSheet`), insert between the description and the "Open/View Original Listing" button:
- A price-change graph (dependency-free SVG). If no price change detected, show the section with text "No price changes detected since {firstSeenAt}".
- Under the original-listing button, a subtle meta row: ss.com created-on date, unique views, total views, like count, want count.
- View counting that works on PWA and Android: +1 total view when user opens the description OR clicks next image; unique views = one account per listing; total views = all qualifying events.

## Confirmed from codebase
- Two web detail surfaces exist, both need the change:
  - `src/components/CarDetailModal.tsx` (group listings): description at lines ~285-292; "Open Original Listing" button at lines ~362-376.
  - `src/components/AllCarsView.tsx` (market listings): description at lines ~701-705; "View original listing" link at lines ~724-733.
- Android `CarDetailSheet.kt` mirrors this layout (`description` ~line 389, "Open Original Listing" button ~line 455-474).
- Schema (`src/db/schema.ts`): `marketListings` has `priceEur`, `previousPriceEur` (2-point only — NO time series), `firstSeenAt` (date first appeared in DB). No `ss_com_created_at`. No views table. `market_votes` stores like/want decisions per user.
- No chart library installed. Use dependency-free SVG (no `npm install`).
- i18n falls back to `en` for missing keys (`src/i18n/index.tsx:132`), so add new keys to `en.ts` only; other locales fall back to English.
- Migrations are idempotent SQL files in `drizzle/` run via `src/db/migrate.ts` (new file `0003_...sql`).
- Android app is a SEPARATE repo at `C:\Users\krist\AndroidStudioProjects\DriveDeck-Android`; this plan covers backend API + PWA + documents the Android contract (Kotlin changes not implemented here).

## Decisions (resolved)
1. Price graph data: new `listing_price_history` time-series table (`id`, `market_listing_id`, `price_eur`, `recorded_at`). Collector seeds a row at `firstSeenAt` on insert and appends a row whenever `priceEur` changes. Graph draws from history; ≤1 distinct price → "No price changes detected since {firstSeenAt}".
2. Views: new `listing_views` table (`id`, `market_listing_id` nullable FK, `group_listing_id` nullable FK [exactly one set], `user_id` nullable FK, `view_type` 'description'|'next_image', `viewed_at`). Dedupe identical (listing, user, type) events within a 2-minute window to prevent double-taps. Unique views = count(distinct user_id where not null). Total views = count of all recorded events.
3. ss.com created-on date: new nullable `market_listings.ss_com_created_at` timestamp. Best-effort extraction added to `src/lib/collector/parsers/ssCom.ts` `parseSsComDetailHtml` (reads "created on" date from bottom of ss.com page). SELECTOR TO BE CONFIRMED against a live ss.com page (not in codebase) — flagged as open risk.
4. Like/want counts: computed from `market_votes` for market listings (already exist on group `listings` via `likeCount`/`wantCount`).
5. New API routes: `POST /api/market/listings/[id]/view` (record a view), `GET /api/market/listings/[id]/stats` (returns `uniqueViews`, `totalViews`, `likeCount`, `wantCount`), `GET /api/market/listings/[id]/price-history` (returns price points). Reuses `requireSession`/`getDb`/`ensureDatabaseReady` patterns.
6. Graph rendered on both web surfaces and Android sheet; for group listings without a linked market listing (`sourceMarketListingId` null), price graph shows "no price history" and ss.com date is blank (views/like/want still apply).

## Ordered tasks
1. DB migration `drizzle/0003_listing_price_history_views.sql`: create `listing_price_history`, `listing_views` tables; add `market_listings.ss_com_created_at`. Idempotent (`IF NOT EXISTS`/`ADD COLUMN IF NOT EXISTS`).
2. `src/db/schema.ts`: add the two new tables + `ss_com_created_at` column; export in `schema` object.
3. `src/types.ts`: add `ssComCreatedAt?: string | null` to `MarketListing`; add stats fields (`uniqueViews`, `totalViews`, `likeCount`, `wantCount`) — decide placement (MarketListing or separate stats type).
4. Collector (`src/lib/collector/runner.ts`): seed price-history row on insert; append row on price change.
5. `src/lib/collector/parsers/ssCom.ts`: extract ss.com created-on date in `parseSsComDetailHtml` (best-effort; flag selector TBD).
6. API routes: view record + stats + price-history (under `src/app/api/market/listings/[id]/`).
7. `src/lib/server/marketQueries.ts` (or route): helpers to compute like/want counts from `market_votes`, unique/total views from `listing_views`, and price-history points.
8. Web PWA: `CarDetailModal.tsx` — insert PriceChangeGraph + meta row between description/categorized-features and bottom bar; fire view event on description render + next-image click.
9. Web PWA: `AllCarsView.tsx` detail panel — same graph + meta row + like/want counts between description and "View original listing"; fire view event on description render + next-image click.
10. i18n `src/i18n/locales/en.ts`: add keys (priceChangeGraph title, "No price changes detected since {date}", ss.com created date label, unique/total view labels, like/want count labels).
11. Android contract (documented, not implemented): `CarDetailPayload` gains `ssComCreatedAt`, `uniqueViews`, `totalViews`, `likeCount`, `wantCount`, `priceHistory`; `CarDetailSheet.kt` renders graph + meta row; `DriveDeckApiClient.kt` adds `recordListingView` + `getListingStats` calls; fires view on description open + next-image click.

## Validation
- `npm run lint` (`tsc --noEmit`) passes.
- New migration applies idempotently against a local Postgres (re-run is a no-op).
- Stats endpoint returns correct unique/total/like/want for a known listing.
- Price-history graph renders line when ≥2 price points; shows "No price changes detected since {firstSeenAt}" when ≤1.
- View recording dedupes rapid repeats (2-min window) and counts unique users once.

## Open risks / questions
- ss.com "created on" HTML selector is unknown; must inspect a live ss.com listing page bottom and update `ssCom.ts` extraction accordingly.
- Group listings (not linked to a market listing) have no price history/ss.com date by design; views still tracked via `group_listing_id`.
- Android Kotlin implementation is in the separate repo and is out of scope for this agent (documented contract only).
