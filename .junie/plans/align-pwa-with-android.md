---
sessionId: session-261221-151819-lsqh
---

# Requirements

### Goal
Bring the PWA’s signed-in experience into parity with the current Android app’s design and functionality, adapting Android patterns to responsive browser/PWA interaction rather than copying Compose layouts literally.

### Scope
- Align navigation and the group/deck experience: group selection and management, car details, voting/swiping, undo, and group listings.
- Align the All cars discovery experience, including feed behavior, filtering, saved presets, and market actions.
- For All cars, retain a feed session across successful swipes, fetch later pages only through the existing cursor/low-water flow, and mirror Android’s bounded card/image loading pattern.
- Keep the All cars page size at 30 while reducing initial feed work with a bounded candidate shortlist and reusable shared recommendation signals.
- Align app preferences and account surfaces, including appearance, language/country, profile/privacy, subscription, and About/legal behavior.
- Keep existing PWA sign-in choices and flows—including OAuth and passkeys—as they are; retain web-only capabilities such as the landing and admin surfaces rather than removing them for parity.
- Keep the shared feed response and cursor contracts unchanged; optimize the measured session-item persistence bottleneck and reduce work through a bounded candidate pool.

### Acceptance Criteria
- Android-covered signed-in workflows have equivalent outcomes and comparable visual hierarchy in the PWA, with mobile-safe web interactions.
- Theme, accent, locale/region, and destination preferences persist across PWA reloads where the Android app persists equivalent preferences.
- Successful All cars votes do not request a new cursorless `limit: 30` feed; the current batch/session remains active and the next cursor page is loaded at the existing low-water threshold.
- Undo restores the previous market card locally; filter/replay resets and failed-request recovery continue to create a fresh feed when required.
- All cars card photos use the existing bounded priority/decode scheduler; the active image is prioritized and the next visible/lookahead photos are prepared without exceeding existing concurrency and retention limits.
- Existing PWA authentication options and stronger web-specific features continue to work.
- Client-side loading addresses repeated requests and image waits; a focused server-side optimization will reduce insert round trips, with the production latency impact verified only after deployment.
- The 30-listing response size remains unchanged; validate the shortlist’s feed quality and query cost before claiming an end-to-end production improvement.

# Technical Design

### Current Implementation
The Android reference is `DriveDeck-Android/app/src/main/java/com/example/DriveDeckViewModel.kt` (`DriveDeckUiState`), with UI in `ui/screens/SettingsScreens.kt`, client persistence in `data/DriveDeckPreferences.kt`, and palette definitions in `ui/theme/Color.kt`. The PWA is coordinated by `src/components/DriveDeckApp.tsx`, which owns navigation/auth/shared state and composes separate screens such as `SwipeDeck`, `ListingsView`, `AllCarsView`, and `ProfileView`. `src/lib/apiClient.ts` and `src/lib/marketApi.ts` already provide typed clients for shared backend workflows; `src/app/globals.css` currently defines a fixed dark palette, and `src/i18n` already supports many languages.

For the loading follow-up, `AllCarsView.tsx` removes a voted listing optimistically, then calls `loadFeed(undefined, false)` after each successful vote. That calls `fetchMarketFeed({ limit: 30, ... })` without a cursor. In `src/app/api/market/feed/route.ts`, a cursorless request creates a new feed session, reads/ranks candidates with `rankMarketCandidates`, writes session items, then returns the page. The view already retains `feedItems`, `feedSessionId`, and `nextCursor`, and has a low-water cursor-prefetch effect at five remaining items. By contrast, the Android `PhysicsSwipeDeck.kt` renders a three-card stack and uses `DeckImagePreloader.kt`; PWA `SwipeDeck.tsx` already follows the equivalent `deck.slice(0, 3)`, six-card preload window, recent-history window, and `useDeckImagePreload` pattern, while market `AllCarsView.tsx` currently renders only its top card and does not invoke that hook.

### Key Decisions
- Work in feature slices through the existing PWA coordinator and views; do not introduce a domain-hook refactor or attempt to share Android UI code.
- Treat Android as the behavior and visual reference, while preserving responsive web conventions and all existing PWA authentication options.
- Reuse the current backend contracts and typed clients; persist Android-equivalent client preferences in browser storage unless an existing server-backed account contract applies. Avoid backend/schema changes unless investigation during implementation proves a required Android behavior has no existing contract.
- Keep the market feed session stable after successful votes: the client already has a batch and cursor, so normal swipes should update local vote/history state rather than restart the expensive cursorless ranking path. Keep full reloads for intentional filter/replay resets and error recovery.
- Reuse `useDeckImagePreload` and `planDeckImagePreload` as the browser implementation of Android’s bounded preload windows; preserve the market-specific card content and only make the top stacked card interactive.

### Proposed Changes
Compare each Android-covered workflow with its PWA counterpart, then close actual behavior and visual gaps without replacing equivalent or stronger web functionality. Map Android’s theme modes, per-mode accent colors, and preference-driven navigation/region settings to the PWA shell and design tokens. For All cars, keep the current feed batch/session after a successful vote, locally restore the latest item on successful undo, and use the existing cursor request only when the batch reaches its low-water threshold. Add the market view to the established three-card stack and bounded image-preload flow already used by the PWA group deck. Keep the shared feed response, page size, and cursor format unchanged; retain PWA-only auth/admin/landing behavior. The initial feed should shortlist a bounded, varied candidate pool, personalize within that pool, and reuse precomputed shared signals where a maintainable refresh/update path exists. Validate relevance and latency against the current full-catalog ranking before asserting production gains.

### Architecture Diagram
```mermaid
graph LR
A[Android reference] --> B[PWA app shell]
B --> C[AllCarsView]
C --> D[Active batch and undo state]
D --> E[Cursor page request]
E --> F[Shared feed API]
F --> G[Feed session and ranking]
C --> H[Bounded image preloader]
H --> I[Browser decoded image window]
B --> J[Browser preference storage]
J --> K[Theme and locale]
```

### File Structure
- Shell, preferences, and styling: `src/components/DriveDeckApp.tsx`, `src/components/TopBar.tsx`, `src/components/MobileTabBar.tsx`, `src/app/globals.css`, `src/types.ts`, and the relevant `src/i18n` modules.
- Group/deck features: `src/components/SwipeDeck.tsx`, `src/components/ListingsView.tsx`, `src/components/CarDetailModal.tsx`, `src/components/GroupModals.tsx`, `src/components/AddListingModal.tsx`, and `src/components/EditListingModal.tsx`.
- Market discovery/loading: `src/components/AllCarsView.tsx` (feed lifecycle, inline `MarketSwipeCard`, stack, and preload integration), `src/components/useDeckImagePreload.ts`, `src/lib/deckImagePreload.ts`, `src/lib/deckImagePreload.test.ts`, `src/lib/marketSwipeUtils.ts`, and `src/lib/marketSwipeUtils.test.ts`. `src/app/api/market/feed/route.ts` is the unchanged cursor/session contract reference; `src/lib/marketApi.ts` remains the client contract.
- Account and informational surfaces: `src/components/ProfileView.tsx` and `src/components/AboutView.tsx`; keep `src/components/AdminPanelView.tsx` available as a web-specific capability.
- Extend relevant existing `src/lib/*.test.ts` tests for preference and workflow logic.

# Testing

### Validation Approach
Use the existing TypeScript and `node:test` conventions; `package.json` provides `npm run lint` (TypeScript checking) and `npm run build`, but no dedicated test script.

### Key Scenarios
- Verify theme mode and accent selection, language/region, and active destination survive reloads and render correctly across responsive breakpoints.
- Verify group selection, vote changes and undo, listing filters/sorts, and management actions preserve existing API contracts and permission behavior.
- Verify All cars filters serialize correctly and cursor-based loading retains server ranking, saved presets, and vote state.
- Verify a successful market vote does not reset the feed session; cursor pagination occurs only at the low-water threshold, while filter/replay resets still start a new session.
- Verify market undo restores the swiped listing without a full refresh, failed vote/undo recovery remains correct, and loading another page does not duplicate or lose cards.
- Verify the market image scheduler prioritizes the current photo, keeps the bounded visible/lookahead/recent windows, respects the existing concurrency/cap, and is disabled when the All cars swipe view is hidden.
- Verify profile/privacy/subscription behavior remains intact and PWA OAuth/passkey authentication options are unchanged.

### Test Changes
Extend the existing `node:test` coverage in `marketSwipeUtils.test.ts` for local remove/restore transitions and `deckImagePreload.test.ts` for any new market-window mapping; retain existing checks for window priority, URL caps, duplicates, and undo photos. Run the existing test suite with the project’s TypeScript runner, then run `npm run lint` and `npm run build`. Runtime network-panel timing remains unverified in this source-only session; do not claim a precise eight-second improvement without a later browser trace.

# Delivery Steps

### ✓ Step 1: Align the app shell and persistent preferences
The PWA shell reflects Android’s navigation and visual system, with equivalent browser-persisted appearance and region preferences.

- Update `DriveDeckApp.tsx`, `TopBar.tsx`, and `MobileTabBar.tsx` to match Android’s app navigation and destination behavior while keeping responsive web patterns.
- Map Android palette tokens into `src/app/globals.css` and implement system/light/dark mode plus separate accent colors by mode.
- Connect language/country and active-destination preferences to the existing `src/i18n` setup and browser storage, following `DriveDeckPreferences.kt` behavior where applicable.
- Leave `AuthModal` and PWA OAuth/passkey sign-in choices unchanged; add focused preference tests and run TypeScript validation.

### ✓ Step 2: Close group and deck workflow gaps
Group selection, car-deck interaction, and group-list management match Android behavior without changing the shared backend contract.

- Compare and update `SwipeDeck.tsx`, `ListingsView.tsx`, `CarDetailModal.tsx`, `GroupModals.tsx`, `AddListingModal.tsx`, and `EditListingModal.tsx` against Android’s deck, group, and listing screens.
- Align voting decisions, undo behavior, listing details, group creation/joining, member roles, and admin actions using existing state and `apiClient.ts` calls.
- Reuse or extend `deckUtils.ts` for pure behavior differences and test vote/undo, filtering, and permission-related logic.

### ✓ Step 3: Match All cars discovery behavior
The PWA All cars experience matches Android’s market discovery behavior while retaining the existing server-ranked feed.

- Compare `AllCarsView.tsx` and `AllCarsFilterDrawer.tsx` with Android’s feed, filter, saved-preset, and market-vote flows; implement only identified gaps.
- Reuse `marketApi.ts` and the existing `MarketFilterCriteria` contracts for cursor pagination, filters, presets, and vote actions.
- Preserve server ranking and cursor/session semantics; extend tests for query serialization, filter state, and pagination edge cases.

### ✓ Step 4: Align account, privacy, and informational surfaces
Android-covered account and informational workflows are represented in the PWA without removing web-specific profile features.

- Compare `ProfileView.tsx` and `AboutView.tsx` with Android’s profile/settings, billing, privacy, and legal screens; close remaining gaps for analytics/app-lock preferences, subscription actions, data export/deletion, and legal content.
- Preserve PWA passkey management and other account capabilities that exceed Android behavior, and retain `AdminPanelView.tsx` as a web-specific surface.
- Add or update focused tests for any extracted pure account/settings logic, then verify the project with `npm run lint` and `npm run build`.

### ✓ Step 5: Keep the All cars feed session across successful swipes
A successful vote advances the loaded PWA batch locally instead of restarting the cursorless 30-item feed request.

- Update `handleVote` in `src/components/AllCarsView.tsx` to keep the current `feedSessionId`, `nextCursor`, and remaining `feedItems`; remove the `loadFeed(undefined, false)` call from the successful-vote path.
- Keep the existing low-water prefetch as the normal way to request more items with `nextCursor`; retain full resets for filter changes, Replay, and recovery from vote or expired-session errors.
- On successful undo, restore the popped `MarketListing` to the front of the local batch and update `totalRemaining`; keep failure recovery and swipe history consistent.
- Extend pure market swipe/feed state helpers and `src/lib/marketSwipeUtils.test.ts` to cover local removal, undo restoration, and failure-safe history behavior.

### ✓ Step 6: Match Android’s stacked card and image-loading window in All cars
The market deck presents a three-card stack and preloads/decode-prioritizes nearby images using the established PWA scheduler.

- In `src/components/AllCarsView.tsx`, derive the first three visible market cards and a six-card preload window from `feedItems`; wire recent `marketSwipeHistory` items and `photoIndex` into `useDeckImagePreload`.
- Keep only the top `MarketSwipeCard` draggable and interactive; render the following cards as non-interactive stack layers while preserving vote buttons, photo navigation, detail opening, and responsive layout.
- Match the existing Android/PWA planner priorities and limits: active image first, bounded lookahead and recent undo images, existing three-request concurrency, and the 20-URL retention cap; use high fetch priority for the active photo and retain a stable placeholder/error fallback.
- Extend `deckImagePreload.test.ts` only for any newly extracted market-window mapping, then run the test suite, `npm run lint`, and `npm run build`.

### ✓ Step 7: Reduce initial feed session insert round trips
The initial cursorless feed creates the same complete ranked session with substantially fewer sequential insert statements, preserving the existing feed response, ranking, and cursor behavior.

- Use the supplied timing log as the baseline: inserting 24,983 session items currently takes about 4.76 seconds in 500-row batches.
- Increase multi-row insert batch size while remaining safely under PostgreSQL's bind-parameter limit for the actual row shape; keep insertion ordering and error behavior intact.
- Add focused coverage for the batch sizing/chunking boundary if the batching logic is extracted, then run relevant tests, `npm run lint`, and `npm run build`.
- Do not claim a live latency improvement until a post-deploy timing log confirms it.

### ✓ Step 8: Bound initial feed candidates and reuse shared signals
Keep `limit=30` and the feed response/cursor contract, while avoiding a full-catalog personalized ranking and per-session persistence of every eligible listing.

- Inspect the current candidate filters/ranking features, indexes, and available scheduled or collector maintenance paths before choosing a bounded shortlist strategy.
- Introduce an indexed, diverse shortlist and apply the existing personalized scorer to that pool; preserve stable ordering and cursor-session semantics for the selected session.
- Reuse shared popularity/impression/quality signals through a refresh or incremental maintenance path appropriate to the existing runtime; avoid recomputing global aggregates for every session.
- Add tests for shortlist limits, filter compatibility, ranking stability, and signal refresh/update behavior; compare shortlist results with full-ranking fixtures for quality regressions.
- Run focused tests, TypeScript validation, and production build; do not claim live latency/relevance improvement without deployed timing and quality evidence.

### ✓ Step 9: Evaluate shortlist quality with offline replay
Measure what the bounded candidate-generation path loses relative to ranking every eligible candidate before changing its retrieval strategy.

- Add a deterministic offline evaluator for representative snapshots containing eligible listings, user votes/filter history, filters, and a session timestamp.
- Report candidate recall and ranked overlap at top 30 and top 100, plus age/source composition, against the full-catalog ranking baseline.
- Add focused tests for metric correctness and run the evaluator only when a representative snapshot is available; do not infer production quality from synthetic fixtures.
- The evaluator and synthetic metric tests are ready; a representative snapshot was not provided, so no real-catalog replay or quality conclusion is recorded.

### ✓ Step 10: Match Android card swipe and image presentation behavior
Compare Android’s card gesture/advance and photo-display lifecycle with the PWA, then close remaining behavioral differences without copying native-only physics literally.

- Compare swipe thresholds, velocity handling, card settling/exit transitions, action-button parity, and visible-stack advancement in `PhysicsSwipeDeck.kt`, `SwipeDeck.tsx`, and `AllCarsView.tsx`.
- Compare photo navigation boundaries, image transition/loading/fallback behavior, and preload/decode priorities in Android’s deck/image components and the PWA card components.
- Implement only verified mismatches, add focused pure tests where behavior is extracted, and preserve the existing feed session and vote API contracts.
- Run focused tests, TypeScript validation, production build, and `git diff --check`; do not claim runtime visual equivalence without a browser/device review.