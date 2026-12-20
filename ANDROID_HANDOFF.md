# DriveDeck — Native Android Handoff Guide

Complete specification extracted from the DriveDeck Next.js web app so a new **Android (Kotlin + Jetpack Compose)** project can match its design, data models, backend APIs, auth flows, legal compliance, and user journeys faithfully.

---

## 0. Ready-to-Paste Starter Prompt (for the New Android Project)

> Build a native Android app (Kotlin + Jetpack Compose + Material 3) for **DriveDeck**, a collaborative car-listing discovery and group swiping app connecting to our existing Next.js + PostgreSQL + Better Auth backend. Match the dark palette (`#0B0D11` background, `#14171D` cards, `#F4F5F7` text, `#F59E0B` amber accents for shared groups & "Want" picks, and `#38BDF8` sky-cyan reserved exclusively for the visually distinct **All cars** Latvia market feed). Include: Auth (email/password, optional Google/Facebook, Credential Manager passkeys), Shared Groups (create, join via code/QR scan, live SSE updates, swipe deck with Pass=0 / Like=1 / Want=3 weights, undo, leaderboard/listings for group admins, add car via URL or screenshot or Android Share Intent), **All cars** Latvia catalog (currently **free** — `paywallEnabled: false`, hide Polar checkout buttons unless server returns `paywallEnabled: true`; swipe deck + Liked/Want shortlist + multi-metric filter sheet + saved presets + send-to-group), Profile (passkey lock, language switcher, opt-in analytics toggle, GDPR JSON export & account deletion requiring typing `DELETE`, link to `/legal`), About, and optional Site Admin panel. Support configuring the backend base URL via build config/env (no hardcoded secrets).

---

## 1. Product, Operator & Compliance Context

- **App Name:** DriveDeck
- **Operator / Data Controller:** Kristiāns Mūrmanis (natural person / private individual, **not** a registered company)
- **Address:** Dižozolu iela 9, Rīga, Latvija
- **Email (Support, Privacy, Legal):** `kristians.murmanis.km7@gmail.com`
- **Hosted Legal Page:** `<BASE_URL>/legal` (public, no login required; covers Operator Notice, GDPR Arts. 12–22, EU Consumer Rights Directive 2011/83/EU, Digital Content Directive 2019/770, Latvian *DVI* `https://www.dvi.gov.lv` and *PTAC* `https://www.ptac.gov.lv`, Cookies & Storage).
- **Current Billing Status:** **FREE / Paywall Disabled** (`PAYWALL_ENABLED="false"` in all `.env*` files). All signed-in users currently receive `effectiveTier: "ultimate"` and `paywallEnabled: false`, unlocking both **All cars** swiping and full multi-metric filters with no payment UI shown. Polar.sh code remains dormant in the backend so billing can be enabled later simply by setting `PAYWALL_ENABLED="true"` and Polar env keys.
- **Consumer Copy Rule:** Never use technical jargon like *"scrape"*, *"scraper"*, *"crawler"*, *"bot"*, or *"parsed"* in user-facing UI strings (say *"refreshed every 12 hours from 8 Latvian car sites and dealers"* or *"read car details automatically"*).

### Active Latvian Market Sources (8)
| Slug | Display Name |
| --- | --- |
| `ss.com` | SS.COM |
| `auto24.lv` | Auto24.lv |
| `mobile24.lv` | Mobile24.lv |
| `mollerauto.lv` | Moller Auto |
| `inchcape.lv` | Inchcape Certified |
| `brcauto.eu` | BRC Auto |
| `bravoauto.lv` | Bravoauto |
| `longo.lv` | Longo |

---

## 2. Design System & Visual Identity

Dark-mode first, crisp automotive aesthetic, minimal clutter, tabular numerals for prices/mileage/counts.

### Color Tokens
| Token | Hex | Usage |
| --- | --- | --- |
| Asphalt (Background) | `#0B0D11` | Primary screen canvas |
| Graphite (Surface) | `#14171D` | Cards, drawers, modals, nav surfaces |
| Graphite Elevated | `#1B1F27` | Active rows, secondary buttons |
| Graphite Hover | `#222732` | Pressed/selected elevation |
| Ivory (Primary Text) | `#F4F5F7` | Headings, primary copy, primary CTA fill (`#0B0D11` text on it) |
| Slate Secondary | `#A1A8B3` | Subtitles, metadata |
| Slate Muted | `#707887` | Footnotes, inactive labels |
| Signal Amber | `#F59E0B` | Shared groups, Admin badges, "Want" (middle star button) |
| Sky Cyan (All cars only) | `#38BDF8` (`sky-400` / `sky-300` / `sky-500`) | Reserved strictly to visually distinguish the **All cars** market feed from normal shared groups |
| Emerald | `#10B981` | Verified email, success banners, "Free access" status |
| Rose | `#F43F5E` / `#E11D48` | Pass/destructive actions, errors, account deletion |
| Hairline Border | `rgba(255, 255, 255, 0.08)` | Subtle card/divider outlines |

### Typography
- **Display / Headings:** `Outfit` (bold / semibold, tight tracking)
- **Body / UI:** `Plus Jakarta Sans`
- **Numbers / Codes / Prices:** `JetBrains Mono` or tabular lining figures (`fontFeatureSettings = "tnum"`)

### Core UX Conventions
- **Swipe Actions & Weights (exact match to backend):**
  - Left — **Pass** (`"pass"`, weight `0`)
  - Center / Star — **Want** (`"want"`, weight `3`) — pinned to the **top** of lists & shortlisted "Liked" tab!
  - Right — **Like** (`"like"`, weight `1`)
- **Edge-to-edge layout:** Use `WindowInsets` (status bar, navigation bar, IME/keyboard padding) and `48.dp` minimum touch targets.
- **No raw HTML rendering:** Never render untrusted listing descriptions as raw HTML; display as plain text.

---

## 3. Recommended Screen & Navigation Map

1. **Signed-Out / Welcome + Auth**
   - Brand intro / interactive preview swipe deck (sample cars)
   - Sign in / Sign up sheet (email + password, forgot password, email verification notice)
   - Conditional Google / Facebook buttons (show only when `/api/auth/config` reports `googleEnabled` / `facebookEnabled`)
   - Passkey sign-in option (Android Credential Manager)
   - Footer link to `<BASE_URL>/legal` (Custom Tab)
2. **Main Authenticated Shell**
   - **Top Bar:** Group selector dropdown (**All cars** visually separated at top with sky-cyan globe icon; **Your Groups** below with admin edit pencil, **New Group**, **Join / QR Scan**), Language selector, and **Add Car (+)** CTA when inside a normal group.
   - **Bottom Navigation Bar:**
     - `Deck` (active group swipe deck — hidden if user has 0 groups)
     - `All cars` (Latvia market feed)
     - `Listings` (visible to **group admins** only)
     - `Profile`
     - `About` (or nested inside Profile on compact phones; `Admin` shown only if `user.role == "admin"`)
3. **Group Swipe Deck (`swipe`)**
   - Full-bleed car card with multi-photo pager, price, year, mileage, engine, transmission, badges
   - Swipe left (Pass), center star (Want), right (Like) + button bar + Undo last swipe
   - Tap card → **Car Detail Sheet** (all images, specs, categorized features, description, source link, vote breakdown, delete for admin)
   - Live real-time sync via SSE (`/api/groups/{id}/stream`)
4. **Group Listings & Leaderboard (`listings`, Group Admins Only)**
   - Sort by score (Want picks pinned), price, year, mileage
   - Filter by vote state (`all`, `want`, `like`, `pass`, `unvoted`)
   - Edit listing details, delete listing, inspect member vote counts
5. **Group Management Sheets**
   - Create Group (name + optional sample cars toggle)
   - Join Group (paste invite code/link OR **CameraX + ML Kit QR scanner**)
   - Manage Group (rename, show QR invite code + share sheet, regenerate invite code, list members, promote/demote admin, remove member)
6. **Add Car Flow (inside a shared group)**
   - Paste car listing URL → `POST /api/scrape-listing` (auto-fills editable draft)
   - Pick/share screenshots (up to multiple images) → `POST /api/scrape-screenshots` (auto-fills editable draft)
   - Manual edit form → `POST /api/groups/{id}/listings`
   - **Duplicate detection:** Warn if normalized URL or same make/model/year/mileage/price already exists in the group
   - **Android Share Target:** Register `ACTION_SEND` (`text/plain` for URLs & `image/*` for screenshots) matching the web manifest's `share_target`
7. **All cars — Latvia Market Feed (`all-cars`)**
   - Visually distinct sky-cyan header (`All cars` · `Latvia · Free` when `!paywallEnabled`)
   - Segmented toggle: **Swipe** | **Liked (count)**
   - **Swipe tab:** Paginated deck (`limit=30`, prefetch next batch when `<= 5` left), undo, tap for full details, send any car into a shared group
   - **Liked tab:** Pinned **Want** cars on top, followed by **Like** cars; quick remove vote & send-to-group
   - **Filters sheet** (enabled for all users when `!paywallEnabled`, gated to `ultimate` when `paywallEnabled`): full multi-metric filter criteria, debounced live match count (`POST /api/market/count`), sort options, and **Saved Search Presets** CRUD
   - **Conditional Paywall Screen:** Only display if `subscription.paywallEnabled == true && effectiveTier == "free"`
8. **Profile (`profile`)**
   - Avatar, name, email, verified badge, resend verification email, send password reset
   - Connected sign-in methods
   - **Passkey (max 1 per account):** Register, verify, remove, optional **Lock app with biometric/passkey**
   - Your Group Roles list
   - Plan & Billing card (shows *"All cars and full filters are currently free for everyone — no subscription needed."* when `paywallEnabled == false`; only shows Polar checkout/portal buttons when `paywallEnabled == true`)
   - Optional Usage Analytics toggle (only if `GET /api/analytics/config` returns non-null `measurementId`; defaults to **denied/off**)
   - **Privacy, data & legal:**
     - **Download my data (JSON)** → `GET /api/account/export` (save via Storage Access Framework / Downloads)
     - **Delete my account** → inline confirmation requiring typing `DELETE` → `DELETE /api/account`
     - Link to `<BASE_URL>/legal`
   - Log Out
9. **About (`about`) & Admin (`admin`, site admins only)**
   - About: Brand overview, 4 pillars, Legal notice card linking to `/legal`
   - Admin: Worker status, 8 source toggles, manual sync trigger, user list & plan override selector

---

## 4. Complete Backend API Reference

All routes live under `<BASE_URL>`. Send cookies (`credentials: include` equivalent via OkHttp `CookieJar`) and `Content-Type: application/json`. Most protected routes require a verified email (`403` if unverified; `401` if signed out; `503` if DB unavailable).

> **Important for Android HTTP clients:** `DELETE /api/account` validates that the `Origin` header (if sent) matches the `Host` / `X-Forwarded-Host` header. Native OkHttp requests that omit `Origin` pass; if you set `Origin`, set it to `<BASE_URL>`.

### Health & Public Config
| Method | Path | Auth | Response |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Health check JSON |
| `GET` | `/api/analytics/config` | Public | `{ measurementId: string \| null }` |
| `GET` | `/api/auth/config` | Public | `{ googleEnabled, facebookEnabled, smtpEnabled, autoVerify }` |
| `POST` | `/api/auth/check-passkey` | Public | Body: `{ email }` → `{ hasPasskey: boolean }` |

### Authentication (Better Auth Catch-All)
Handled by Better Auth under `/api/auth/[...all]` (standard Better Auth REST endpoints):
- Sign up email: `POST /api/auth/sign-up/email`
- Sign in email: `POST /api/auth/sign-in/email`
- Sign out: `POST /api/auth/sign-out`
- Get session: `GET /api/auth/get-session`
- Password reset request / reset: `POST /api/auth/request-password-reset`, `POST /api/auth/reset-password`
- Email verification: `POST /api/auth/send-verification-email`, `GET /api/auth/verify-email`
- Social OAuth: `POST /api/auth/sign-in/social` (Custom Tabs / deep-link callback)
- Passkeys (WebAuthn, **max 1 per account enforced server-side**): `/api/auth/passkey/generate-register-options`, `/api/auth/passkey/verify-registration`, `/api/auth/passkey/generate-authenticate-options`, `/api/auth/passkey/verify-authentication`, `/api/auth/passkey/list-user-passkeys`, `/api/auth/passkey/delete-passkey`
- Polar (only mounted when `PAYWALL_ENABLED="true"` and Polar keys set): `POST /api/auth/checkout`, `POST /api/auth/customer/portal`, `POST /api/auth/polar/webhooks`

### Bootstrap & Billing
| Method | Path | Auth | Response |
| --- | --- | --- | --- |
| `GET` | `/api/bootstrap` | Optional (cookie check) | `{ authenticated, user, providerIds, passkeys, memberships, subscription, authConfig }` |
| `GET` | `/api/billing/status` | Session (any email state) | `{ subscription: SubscriptionSummary }` |

### Groups & Live Stream
| Method | Path | Auth | Request / Response |
| --- | --- | --- | --- |
| `GET` | `/api/groups` | Verified | `{ memberships: GroupMembership[] }` |
| `POST` | `/api/groups` | Verified | Body: `{ name, includeSamples: boolean }` → `{ groupId, groupName, inviteCode }` |
| `POST` | `/api/groups/join` | Verified | Body: `{ invite: string }` (code or full invite URL) → `{ groupId, groupName }` |
| `GET` | `/api/groups/{id}` | Group member | `{ group, members, listings, votes }` |
| `PATCH` | `/api/groups/{id}` | Group admin | Body: `{ name }` → `{ group }` |
| `POST` | `/api/groups/{id}/invite` | Group admin | Regenerates invite code → `{ inviteCode }` |
| `PATCH` | `/api/groups/{id}/members/{uid}` | Group admin | Body: `{ role: "admin" \| "member" }` → `{ ok: true }` |
| `DELETE` | `/api/groups/{id}/members/{uid}` | Group admin | `{ ok: true }` |
| `GET` | `/api/groups/{id}/stream` | Group member | **SSE** (`text/event-stream`): emits `event: connected` and `event: update` (JSON payload) + `: heartbeat` comments every 25s |

### Group Listings & Votes
| Method | Path | Auth | Request / Response |
| --- | --- | --- | --- |
| `POST` | `/api/groups/{id}/listings` | Group member | Body: `ScrapedListingDraft` → `{ listing: CarListing }` |
| `PATCH` | `/api/groups/{id}/listings/{listingId}` | Group admin | Body: `ScrapedListingDraft` → `{ listing: CarListing }` |
| `DELETE` | `/api/groups/{id}/listings/{listingId}` | Group admin | `{ ok: true }` |
| `POST` | `/api/groups/{id}/listings/{listingId}/vote` | Group member | Body: `{ decision: "pass" \| "like" \| "want" }` → `{ listing, vote }` |
| `DELETE` | `/api/groups/{id}/listings/{listingId}/vote` | Group member | Undo vote → `{ ok: true, listing: CarListing \| null }` |

### Single-Car Extraction (Add Car)
| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/scrape-listing` | Verified | Extract editable `ScrapedListingDraft` from a single user-pasted car URL |
| `POST` | `/api/scrape-screenshots` | Verified | Extract editable `ScrapedListingDraft` from uploaded listing screenshots (OCR/Gemini) |

### Market Catalog ("All cars")
When `PAYWALL_ENABLED="false"`, all verified users pass Plus and Ultimate guards automatically.

| Method | Path | Auth / Tier | Request / Response |
| --- | --- | --- | --- |
| `GET` | `/api/market/summary` | Public (aggregates only) | `{ availableCars, newLast24h, sourcesCount, lastUpdatedAt, plusPriceEur, ultimatePriceEur, polarConfigured, paywallEnabled }` |
| `GET` | `/api/market/feed` | Plus+ | Query: `cursor`, `limit`, plus filter params below → `{ items: MarketListing[], totalRemaining, nextCursor }` |
| `POST` | `/api/market/count` | Ultimate | Body: `MarketFilterCriteria` → `{ totalMatches, unvotedMatches }` |
| `GET` | `/api/market/options` | Ultimate | `{ sources, makes, bodyStyles, drivetrains, colors, cities }` |
| `GET` | `/api/market/shortlist` | Plus+ | `{ items: MarketListing[], wantCount, likeCount }` (Want sorted first) |
| `POST` | `/api/market/listings/{id}/vote` | Plus+ | Body: `{ decision }` → `{ ok: true }` |
| `DELETE` | `/api/market/listings/{id}/vote` | Plus+ | `{ ok: true }` |
| `POST` | `/api/market/listings/{id}/send-to-group` | Plus+ & group member | Body: `{ groupId }` → `{ ok: true, listingId, groupId }` |
| `GET` | `/api/market/presets` | Ultimate | `{ presets: MarketFilterPreset[] }` |
| `POST` | `/api/market/presets` | Ultimate | Body: `{ name, filters: MarketFilterCriteria }` → `{ preset }` |
| `DELETE` | `/api/market/presets/{id}` | Ultimate | `{ ok: true }` |

**Filter Query Params for `GET /api/market/feed`:**
`q`, `sources` (csv), `makes` (csv), `model`, `priceMin`, `priceMax`, `yearMin`, `yearMax`, `mileageMin`, `mileageMax`, `engineTypes` (csv), `transmissions` (csv), `bodyStyles` (csv), `drivetrains` (csv), `powerKwMin`, `powerKwMax`, `displacementLMin`, `displacementLMax`, `colors` (csv), `cities` (csv), `sellerTypes` (csv), `hasTaValid` (`true`), `onlyPriceDrops` (`true`), `hasVin` (`true`), `featuresQuery`, `postedWithinDays`, `sort` (`newest` | `price_asc` | `price_desc` | `year_desc` | `mileage_asc` | `power_desc`).

### GDPR Account Self-Service
| Method | Path | Auth | Request / Response |
| --- | --- | --- | --- |
| `GET` | `/api/account/export` | Session (any email state) | Downloads JSON attachment `drivedeck-my-data.json` (profile, provider IDs, passkey metadata, memberships, group votes, All cars votes, saved filter presets, subscription summary — **no password hashes or raw tokens**) |
| `DELETE` | `/api/account` | Session + Origin check | Body: `{ "confirm": "DELETE" }` → cascades all user data in PostgreSQL, clears cookies, returns `{ ok, hadActiveSubscription, message }` |

### Admin Panel (Site Admins Only, `user.role == "admin"`)
| Method | Path | Request / Response |
| --- | --- | --- |
| `GET` | `/api/admin/overview` | `{ stats, sources: CollectorSourceInfo[], runs: CollectorRunInfo[] }` |
| `PATCH` | `/api/admin/sources/{slug}` | Body: `{ enabled: boolean }` → `{ ok: true }` |
| `POST` | `/api/admin/sync` | Body: `{ sourceSlug: string \| "all" }` → `{ ok, runId, alreadyQueued? }` |
| `GET` | `/api/admin/users?q=` | `{ users: AdminUserRow[] }` |
| `PATCH` | `/api/admin/users/{id}/plan` | Body: `{ adminOverrideTier: "free" \| "plus" \| "ultimate" \| null }` → `{ ok: true }` |

---

## 5. Core Data Models & Enums

```kotlin
// Enums (exact wire values)
// EngineType: "Petrol" | "Diesel" | "Hybrid" | "Plug-in Hybrid" | "Electric" | "Other"
// TransmissionType: "Automatic" | "Manual"
// GroupRole: "admin" | "member"
// UserRole: "user" | "admin"
// VoteDecision: "pass" (0) | "like" (1) | "want" (3)
// PlanTier: "free" | "plus" | "ultimate"
// SubscriptionStatus: "free" | "active" | "trialing" | "past_due" | "canceled" | "revoked" | "incomplete"
// SellerType: "private" | "dealer" | "unknown"
// MarketSortOption: "newest" | "price_asc" | "price_desc" | "year_desc" | "mileage_asc" | "power_desc"
```

### `CarListing` (shared group listing)
`id`, `groupId`, `title`, `make`, `model`, `year`, `price` (Double), `currency` (e.g. `"EUR"`), `engineType`, `transmission`, `mileageKm`, `color`, `fuelConsumption`, `description`, `images: List<String>`, `categorizedFeatures: List<{ category: String, items: List<String> }>`, `sourceUrl`, `addedBy`, `addedByName`, `voteScore`, `wantCount`, `likeCount`, `passCount`, `createdAt`, `updatedAt`.

### `MarketListing` (All cars catalog listing)
`id`, `sourceSlug`, `sourceName`, `externalId`, `vin: String?`, `title`, `make`, `model`, `year`, `priceEur`, `previousPriceEur: Double?`, `engineType`, `engineDisplacementL: Double?`, `powerKw: Int?`, `transmission`, `drivetrain: String?`, `bodyStyle: String?`, `mileageKm`, `color`, `city: String?`, `sellerType`, `taValidUntil: String?`, `fuelConsumption`, `images: List<String>`, `categorizedFeatures`, `description`, `sourceUrl`, `isActive`, `firstSeenAt`, `lastSeenAt`, `userDecision: String?`, `userVotedAt: String?`.

### `SubscriptionSummary`
`tier`, `effectiveTier`, `status`, `currentPeriodEnd: String?`, `cancelAtPeriodEnd: Boolean`, `adminOverrideTier: String?`, `polarConfigured: Boolean`, `plusPriceEur: Int` (`5`), `ultimatePriceEur: Int` (`12`), `hasActivePortal: Boolean`, `paywallEnabled: Boolean?`.

---

## 6. Supported Languages (28)

Stored locally under key `drivedeck_lang` in web (use DataStore in Android). Default: `en`.
Full list from `src/i18n/types.ts`:
`en`, `lv`, `lt`, `et`, `ru`, `uk`, `kk`, `pl`, `cs`, `sk`, `sl`, `de`, `nl`, `fr`, `es`, `it`, `pt`, `sv`, `da`, `fi`, `nb`, `hu`, `ro`, `bg`, `hr`, `el`, `ga`, `mt`.

*(Exact translation strings live in `/src/i18n/locales/` in the web repo.)*

---

## 7. Android Native Architecture Recommendations

- **Stack:** Kotlin, Jetpack Compose, Material 3 (dark theme only), Navigation Compose, Retrofit/Ktor + kotlinx.serialization, OkHttp with persistent encrypted `CookieJar` (EncryptedSharedPreferences / Keystore) for Better Auth session cookies, Coil for car image loading + caching.
- **Passkeys & Auth:** Use **Android Credential Manager** (`androidx.credentials`) backed by Digital Asset Links (`/.well-known/assetlinks.json` hosted on the backend domain) for passkeys matching `WEBAUTHN_RP_ID`.
- **Realtime:** OkHttp SSE (`okhttp-sse`) subscribed to `/api/groups/{id}/stream` while a group screen is active; reconnect with exponential backoff.
- **QR Invite Scanning:** CameraX + ML Kit Barcode Scanning (parses raw invite codes or full DriveDeck invite URLs).
- **Share Intent:** `<intent-filter>` for `ACTION_SEND` (`text/plain` URLs and `image/*` screenshots) that routes straight into the Add Car extraction screen.
- **Swipe Gestures:** Compose pointer-input drag cards with rotation/alpha stamps (Pass / Like / Want), spring physics, haptic feedback, and an Undo button.
- **Offline Caching:** Room database cache for the active group's listings/votes + last-seen shortlist so the app opens fast on flaky mobile connections.
- **Analytics (Optional, Opt-In):** If Firebase/GA4 is added later, **default collection to disabled** until the user explicitly opts in (GDPR / ePrivacy compliance) and provide a toggle in Profile matching the web app. Never log emails, names, or IDs.
- **Environment URLs:** Never hardcode secrets or production tokens. Pass `BASE_URL` via `BuildConfig`. Remember to test against HTTPS in production (and allow `usesCleartextTraffic` only in `debug` builds for `http://10.0.2.2:3000`).

---

## 8. Key Web Repo Files to Reference

- `/src/types.ts` — All TypeScript domain interfaces & enums
- `/src/db/schema.ts` — PostgreSQL Drizzle schema (16 tables, cascade delete rules)
- `/src/lib/auth.ts` — Better Auth setup, passkey max-1 rule, conditional Polar plugin
- `/src/lib/server/entitlements.ts` — `PAYWALL_ENABLED` toggle & tier resolution
- `/src/lib/apiClient.ts` & `/src/lib/marketApi.ts` — Every client-side API call & query builder
- `/src/lib/deckUtils.ts` — Vote weights, undo deltas, URL normalization, duplicate detection
- `/src/app/legal/page.tsx` — Exact legal text & operator details
- `/src/i18n/locales/` — All 28 language dictionaries
- `/SELF_HOSTING.md` & `/.env.example` — Self-hosting, Docker Compose, and collector setup
