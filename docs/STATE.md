# Primal Directive — Shared Multi-Agent State

> **Mandatory Protocol:** Every agent (**Antigravity, Cursor, OpenCode, Jules**) MUST read this file before starting work and append a 3-bullet handoff entry under **Recent Agent Handoffs** before finishing. Never write secrets or token values into this file.

---

## Current Live Status

| Component | Status | Notes |
| --- | --- | --- |
| **Production App** (`https://primal-directive-loose-ends-co.vercel.app`) | **LIVE & HEALTHY (`HTTP 200` on `/api/health`)** | Backed by Neon Postgres `neon-cerulean-candle`. Migrations `0001`–`0016` landed cleanly on `main` (`52a79c2`, `dpl_9H6pBRz6aNNkzUxDnm8SWpnhtja1`). |
| **Production Database (Neon `neon-cerulean-candle`)** | **ACTIVE_HEALTHY (IPv4, No Auto-Pause)** | Replaced suspended Vercel Supabase stores (`supabase-carmine-lever`, `supabase-camel-flame`). `DATABASE_URL` auto-injected in Production & Preview. |
| **Auth & Sign-In** | **PASS (Google + Email/Pass Live)** | `scripts/oauth-state-smoke.mjs` passed (`HTTP 200`, host-only `__Host-` state cookie). Microsoft OAuth ready once Entra creds are verified. |
| **Band Discovery, Scoring & Conversion (`/signals` → `/gigs`)** | **LIVE & CLOSED-LOOP** | `POST /api/intake/agent-signal` (Bearer `AGENT_WEBHOOK_SECRET`) scores band/live-music signals (`0011`), surfaces them on `/signals`, and converts them idempotently into `status: "lead"` gigs (`0012`) linked to `/gigs?gig=<id>`. |

---

## Active Branch / PRs

- **Merged:** PR #274 (`0009` + `0010`), PR #275 (`0011_agent_signals_scoring.sql`), PR #277 (`0012_agent_signals_conversion.sql`), PR #276 (Band & live-music scout pivot + scheduled workflow).
- **Stale Open PR:** `#264` (`feat/microsoft-signin-20261022`) — superseded by merged PR `#265`; safe to close.

---

## Recent Agent Handoffs

### 2026-12-08 00:21 EST — OpenCode
- **Public self-serve funnel (`feat/public-funnel-vip-and-domain-prep`):** Added unauthenticated `/check` (free 8-rule settlement & merch leak calculator reusing `auditShowSettlement` + `buildSettlementDisputeMemo`, 1-click sample show, expected-vs-settled `tabular-nums` figures, per-rule orange variances, locked memo + run roll-up preview with `$49`/`$299` pass CTAs respecting `billingAvailability()`) and `/compare` (flat-pass pricing vs typical per-seat touring tools), linked from the sign-in screen and `/pricing`; added `public/llms.txt` and `SoftwareApplication` + `FAQPage` JSON-LD in `src/routes/__root.tsx`.
- **Friends-beta VIP & dynamic `APP_ORIGIN`:** `BETA_VIP_EMAILS` (comma-separated, case-insensitive) now grants full access via `hasFullAccess`/`requirePaid` even after `BILLING_ENABLED=true`; `APP_ORIGIN` resolves from `APP_ORIGIN`/`BETTER_AUTH_URL` with the production URL as fallback; unit tests cover VIP gating, origin resolution, and anonymous `/check` + `/compare` rendering.
- **Verification & next step:** `typecheck`, lint, unit/billing tests, full browser acceptance, and Vite build locally; then push PR, wait for green CI, squash-merge, promote the Vercel production deployment, and smoke-check the live routes. `BILLING_ENABLED` / `STRIPE_LIVE_VERIFIED` stay off.

### 2026-12-07 20:47 EST — OpenCode
- **Brand mark & lockups (`feat/settlement-auditor-10state-avails-billing`):** Added the "Deadhead Cut / Corridor Lock" vector set in Deep Navy `#0A1628` / Burnt Orange `#EA580C` (`public/brand/primal-directive-mark.svg`, `-lockup-horizontal.svg`, `-lockup-stacked.svg`, `-mono.svg`, refreshed `public/favicon.svg`) and `src/components/brand-logo.tsx` (`<BrandLogo variant="mark" | "horizontal" | "stacked" | "mono" />`), wired into the sidebar + mobile nav, the sign-in screen, `/pricing`, and the printable `/day-sheet` header.
- **Pricing & Vault alignment:** Standardized five tiers in `billing-policy.ts` (source of truth: `$49` Weekend / Short-Run Pass ≤5 shows/21-day, `$299` Full Tour Audit Pass ≤20 shows/60-day, `$199/mo` Tour Manager & Venue Pro, `$599/mo` Roster & Agency Command, `$19/mo` Off-Season Vault retention), with `/pricing` showing 3 primary cards (pass card with tier toggle + 2 subscriptions) and Vault checkout only in the `/account` retention flow; migration `0019_off_season_vault_plan.sql` widens the subscription plan check. Missing live/test Stripe Price env vars now fail closed (`priceFor` throws before any Stripe call, no placeholder Price ids; live billing requires all five Price envs).
- **Verification & next step:** Targeted billing/policy/migration/brand tests, full script + src suites (2 pre-existing Windows symlink-privilege failures in untouched CLI tests), `typecheck`, ESLint on touched files, and a Vite build all pass locally; owner to set the five live/test Stripe Price env vars, run the PowerShell gate list from the handoff summary, then open the PR.

### 2026-12-07 18:50 EST — Antigravity
- **Migration `0018`, 8-Rule Settlement Leak Auditor & Square Merch Reconciler (`feat/settlement-auditor-10state-avails-billing`):** Added `migrations/0018_settlement_auditor_corridor_billing.sql` (`pd_audit_passes`, `show_settlement_audits`, `corridor_routing_runs` with RLS + widened `pd_subscriptions` plan check), pure `src/lib/settlement-auditor.ts` (8 deterministic leak rules, `parseSquareMerchCsv`, `buildSettlementDisputeMemo`), `src/lib/settlement-audits.ts` (`authMiddleware` persistence), and `src/components/settlement-leak-auditor-panel.tsx` wired into `GigDrawer` (`Economics` tab).
- **10-State Detour-Mile Gap Scorer, 50-Venue Seed & High-Margin Stripe Cutover:** Added `data/corridor-venues-50.json` (25 Tier-1 WV-adjacent hub clubs + 25 Tier-2 expansion rooms across `WV, PA, OH, KY, TN, NC, VA, DC, IN, IL`), `scoreCorridorDetourGap()` in `src/lib/tour-intelligence.ts` wired into `/signals`, and cut over `billing-policy.ts`, `billing.server.ts`, `billing.ts`, `pricing.tsx`, and `account.tsx` to `audit_pass` (`$299` one-time), `tour_pro` (`$199/mo`), and `roster_command` (`$599/mo`).
- **Grok Bots & 30-Day `$0`-Spend Playbook:** Published `docs/GROK_BOTS_AND_30D_PLAYBOOK.md` (`corridor-avails-scout` & `settlement-leak-hunter` configs + 30-day zero-ad-spend outreach/teardown playbook) and verified full test, typecheck, lint, and Vite build gates.

### 2026-11-28 17:55 EST — Antigravity
- **Immersive Flight-Deck Map, MPC Merch POS & Show Day HUD (`feat/immersive-flightdeck-pos-hud`):** Built `src/components/tour-route-map.tsx` (interactive glowing US Touring Route Map with color-coded drive arcs, corridor lead beacons, live HUD telemetry, and Recharts Stop-by-Stop Net Yield Horizon chart) wired into `/tour`.
- **MPC-Style Live Merch Table POS & Show Day HUD:** Created `src/components/merch-pos-modal.tsx` (full-screen tactile pad grid, live stock counters, Quick Cash Tender + Change Due, optional Web Audio synth clicks, show-linked checkout) launched from `/merch`; added live 1-second Show Day Countdown HUD + **Backstage Red** night-vision mode to `/day-sheet` (`src/routes/day-sheet.tsx`).
- **Verification & Next Step:** Added unit tests for `projectUsCityPoint()` and `computeShowDayHudState()` in `src/lib/tour-intelligence.test.ts`; running all verification gates, opening PR, merging on green CI, promoting to production, and verifying live.

### 2026-11-28 09:47 EST — Antigravity
- **Next-Level UI/UX & Interactions (`feat/next-level-ux-interactions`):** Refactored `GigDrawer` (`src/components/forms.tsx`) into a **4-tab command drawer** (`Overview` · `Economics` · `Advance` · `Pitch`) right beneath the sticky Net-Yield & Settlement header; added Linear-style keyboard triage (`J/K`, `C`, `A`, `E`, `/`) + shimmer skeletons on `/signals` (`src/routes/signals.tsx`) and `↑`/`↓`/`Enter` keyboard navigation inside `⌘K` (`src/components/app-shell.tsx`).
- **Direct Manipulation & Road Ergonomics:** Added HTML5 drag-and-drop across Board columns + 1-click stage quick-advance pills with **Undo toast** on `/gigs` (`src/routes/gigs.tsx`), and 1-tap **Open in Maps ↗**, **Call**, and **Text** actions on `/day-sheet` (`src/routes/day-sheet.tsx`).
- **Verification & Next Step:** Running all tests, `typecheck`, `lint`, and production build, then opening PR, merging on green CI, promoting to production, and verifying live.

### 2026-11-28 09:26 EST — Antigravity
- **Tour Intelligence, Splits, Venue Memory & `.ics` Sync (`feat/tour-intelligence-splits-ics`):** Created pure `src/lib/tour-intelligence.ts` (`computeBandSettlementSplits`, `buildVenueMemory`, `estimateTourDriveLeg`, `buildTourIcsCalendar`) and unit suite `src/lib/tour-intelligence.test.ts`.
- **Financial Truth & Road Logistics UI:** Wired **Venue Memory**, 1-click **`Pull from /merch`**, **Band Fund % + Per-Member Split Payouts**, **Copy Settlement Receipt**, and idempotent **Post to `/money` ledger** into `GigDrawer` (`src/components/forms.tsx`); added stop-to-stop **Drive/Mileage/Fuel legs** (with `>=6h` fatigue warnings) and **`Export .ics`** to `/tour` (`src/routes/tour.tsx`) and `/calendar` (`src/routes/calendar.tsx`); added **Next Booked Show Countdown + Open Day Sheet** strip to Command Center (`src/routes/board.tsx`).
- **Verification & Next Step:** Running full unit/script tests, `typecheck`, `lint`, and `vite build`, then opening PR, merging on green CI, promoting to production, and verifying live routes.

### 2026-11-28 08:28 EST — Antigravity
- **PR #285 Merged & Live (`main@790bf7d`, `dpl_Dhra2t5YhkDHdiJCsUuHFNnVM4Q7`):** Squash-merged `feat/show-advance-day-sheet` into `main` (`790bf7d095feefd19b5aa0b1ca1e0977acb4c1cb`) after green CI (`validate`, `verify`, preview deploy), confirmed `[migrate] applied 0016_show_advance_day_sheet.sql` on Neon Postgres `neon-cerulean-candle`, and promoted `primal-directive-hqyi68nhr-loose-ends-co.vercel.app` to `https://primal-directive-loose-ends-co.vercel.app`.
- **All Live Production Checks PASSED (Zero Extra Test Rows):** `GET /api/health` → `200` (`commit: 790bf7d095feefd19b5aa0b1ca1e0977acb4c1cb`), `scripts/oauth-state-smoke.mjs` → `200`, `GET /signals` → `200` (6,322B), `GET /gigs` → `200` (5,935B), and `GET /day-sheet` → `200` (6,034B).
- **Next Step:** Open a booked or hold gig in `GigDrawer` (`/gigs?gig=<id>`), fill out **Section 5: Show advance & day-of-show logistics**, test **Copy Advance Email** and **Copy Band Call-Sheet**, and open **`/day-sheet?gig=<id>`** to verify `Print / Save PDF`.

### 2026-11-27 23:32 EST — Antigravity
- **Migration `0016` & Show Advance Helpers (`feat/show-advance-day-sheet`):** Added `migrations/0016_show_advance_day_sheet.sql` (`load_in_time`, `soundcheck_time`, `doors_time`, `set_time`, `curfew_time`, `venue_address`, `parking_load_in_notes`, `production_contact`, `backline_wifi_notes`, `guest_list_hospitality`, registered in `scripts/migration-plan.test.mjs`), extended `Gig` & `gigSchema`, and added pure `buildVenueAdvanceEmail()` and `buildBandCallSheetText()` helpers in `src/lib/agent-signal-scoring.ts`.
- **`GigDrawer` Section 5 & Print-Ready Road Day Sheet (`/day-sheet`):** Added Section 5 (**Show advance & day-of-show logistics**) with **Open Day Sheet**, **Copy Advance Email** (2s `Copied!`, human-reviewed only), and **Copy Band Call-Sheet** in `src/components/forms.tsx`; created mobile & `@media print`-ready `src/routes/day-sheet.tsx` (with `print:hidden` shell chrome in `src/components/app-shell.tsx`) and direct **Day Sheet →** links on `/gigs` cards.
- **Verification & Next Step:** Added unit & PGlite `0016` persistence tests in `src/lib/agent-signal.test.ts`. Verified tests, `typecheck`, `lint`, and production build; opened PR for review before merging into `main`.

### 2026-11-27 23:24 EST — Antigravity
- **PR #284 Merged & Live (`main@aac7a9e`, `dpl_57m1m2qtVA3NLaNZGVn697o71FYG`):** Squash-merged `feat/settlement-and-run-rollup` into `main` (`aac7a9ec0e69c85f3580e3cc9e33a6209f5d109d`) after green CI (`validate`, `verify`, preview deploy), confirmed `[migrate] applied 0015_post_show_settlement_and_runs.sql` on Neon Postgres `neon-cerulean-candle`, and promoted `primal-directive-6y2c06m52-loose-ends-co.vercel.app` to `https://primal-directive-loose-ends-co.vercel.app`.
- **All Live Production Checks PASSED:** `GET /api/health` → `200` (`commit: aac7a9ec0e69c85f3580e3cc9e33a6209f5d109d`), `scripts/oauth-state-smoke.mjs` → `200`, `GET /signals` → `200` (6,032B), `GET /gigs` → `200` (5,733B), and `POST /api/intake/agent-signal` (`band-settlement-check-2026-11-27`) → `201` insert (`fitScore: 100`) + `200` deduplicated.
- **Next Step:** Open `/gigs` in a signed-in browser to test the **Multi-Date Run Roll-Up** summary pills and open a lead in `GigDrawer` (`/gigs?gig=<id>`) to enter **Section 4: Post-show settlement (Forecast vs. Actuals)** and verify live variance in the sticky header.

### 2026-11-27 23:12 EST — Antigravity
- **Migration `0015` & Post-Show Settlement (`feat/settlement-and-run-rollup`):** Added `migrations/0015_post_show_settlement_and_runs.sql` (`actual_payout`, `actual_attendance`, `actual_merch_gross`, `actual_road_and_room_cost`, `settled_at`, `settlement_note`, `run_label` + partial indexes, registered in `scripts/migration-plan.test.mjs`) and extended `Gig` types/persistence schemas plus pure `computePostShowSettlement()` & `computeMultiDateRunRollup()` helpers in `src/lib/agent-signal-scoring.ts`.
- **`GigDrawer` Forecast vs. Actuals & `/gigs` Multi-Date Run Roll-Up:** Added Section 4 (**Post-show settlement**) and `Multi-date run label` inside `src/components/forms.tsx` with live `tabular-nums` Settled Net, Actual Merch \$/Head, and Variance surfaced in the sticky summary header; added the **Multi-Date Run Roll-Up** summary panel and run-filter pills on `src/routes/gigs.tsx` highlighting overall break-even status across tight mid-week stops.
- **Verification & Next Step:** Added unit & PGlite `0015` persistence tests in `src/lib/agent-signal.test.ts`. Verified tests, `typecheck`, `lint`, and production build; opened PR for review before merging into `main`.

### 2026-11-27 22:55 EST — Antigravity
- **Elite OS System & Interface Upgrade (`feat/elite-os-upgrade`):** Grouped sidebar navigation into **Booking / Operations / Business**, added `Signals` to the 5-slot mobile bottom bar, removed the dead `SCENE INTEL` pill, upgraded `⌘K` into a workspace command search (pages, saved gigs, contacts, quick actions), and collapsed `/gigs` Gmail debug tools into a clean expandable panel.
- **Closed-Loop Booking Flow (`/signals` → `/gigs` → `/tour` → `/outreach`):** Wired `0014` Pre-Show Net Yield into `/tour` (live gross, road/room + linked costs, net yield, break-even heads, clickable stops), added **Open in Outreach →** from `GigDrawer` to `/outreach?gig=<id>` (auto-prefills recipient, source URL, subject, and draft; human-reviewed only), and added `/signals` keyword search, **Needs triage** filter, and 1-click **My gap** auto-anchors from booked/hold shows.
- **Zero-Warning Hygiene & Verification:** Cleared all 3 lingering ESLint warnings (`app-shell.tsx`, `use-current-user.ts`, `outreach-audit.ts`), renamed `Production Health Keepalive` workflow, added unit tests in `src/lib/agent-signal.test.ts`, and verified tests, typecheck, lint (0 errors / 0 warnings), and production build.

### 2026-11-27 17:03 EST — Antigravity
- **PR #282 Merged & Live (`main@c318b24`, `dpl_2wjTmcsDSbk7nbekT6WVMFweM6CA`):** Squash-merged `feat/preset-gap-sort-reset` into `main` (`c318b24130fbc029b291d7497d7dfda48ad91ef2`) after green CI (`validate`, `verify`, preview deploy) and promoted `primal-directive-c0u09q95w-loose-ends-co.vercel.app` to `https://primal-directive-loose-ends-co.vercel.app` (`[migrate] up to date.` for `0001`–`0014` on Neon Postgres `neon-cerulean-candle`).
- **Live Production Checks PASSED (Zero Extra Test Rows):** `GET /api/health` → `200` (`commit: c318b24130fbc029b291d7497d7dfda48ad91ef2`), `scripts/oauth-state-smoke.mjs` (`AUTH_SMOKE_ORIGIN=https://primal-directive-loose-ends-co.vercel.app`) → `200`, `GET /signals` → `200` (5,952 bytes, clean SSR HTML), and `GET /gigs` → `200` (clean SSR HTML).
- **Next Step:** Open `/signals` in a signed-in browser, apply a restrictive filter (e.g. `Archived` + `Low`), then click each Southeast/Midwest corridor preset (`I-40 · Nashville → Asheville`, `I-75 · Nashville → Atlanta`, `I-65 · Nashville → Chicago`, `Midwest · Louisville → Appleton`) to confirm anchors populate, sort switches to **Gap fit**, and matching leads surface immediately.

### 2026-11-27 16:56 EST — Antigravity
- **Touring Corridor Presets & Stale-Filter Reset (`feat/preset-gap-sort-reset`):** Added 4 Southeast & Midwest touring corridor presets (`I-40 · Nashville → Asheville`, `I-75 · Nashville → Atlanta`, `I-65 · Nashville → Chicago`, `Midwest · Louisville → Appleton`), expanded `REGION_ALIASES` for Midwest states (`KY`, `IN`, `IL`, `OH`, `WI`), and added pure state helpers (`applyCorridorPreset`, `clearAnchorsFromFilterState`, `createDefaultSignalsFilterState`) in `src/lib/agent-signal-scoring.ts`.
- **`/signals` UX Wiring (`src/routes/signals.tsx`):** Clicking any touring corridor preset populates `Prev stop`, `Prev date`, `Next stop`, and `Next date`, switches `Sort` to **Gap fit** (`gap`), and resets active status/priority filters to `all` so matching routing signals surface immediately; manual anchor edits clear the active preset pill, and `Clear anchors` / `Reset filters & anchors` stay predictable.
- **Verification & Next Step:** Added unit tests in `src/lib/agent-signal.test.ts` verifying preset anchor population, gap-sort switch, stale filter reset, and `Clear anchors` behavior. Ran tests, `typecheck`, `lint`, and production build; opened PR for review before merging into `main`.

### 2026-11-27 16:53 EST — Antigravity
- **Southeast & Midwest Queue Expansion Merged & Live (PR #281, `main@6b546d1`, `dpl_4qepxg9wAa8qfExF5wbLCyeKkxEz`):** Appended 7 verified `https://` Southeast & Midwest live-music opportunities to `data/lead-scout-queue.json` (13 total: Cat's Cradle, The Pour House Music Hall, Zanzabar, HI-FI Indy, The Empty Bottle, MOTR Pub, Mile of Music), tightened `scripts/lead-scout-push.mjs` to `https:`-only + non-X/Twitter, and added a full queue-integrity test in `scripts/lead-scout-push.test.mjs`.
- **Production Double-Push PASSED:** Promoted `dpl_4qepxg9wAa8qfExF5wbLCyeKkxEz` (`GET /api/health` → `200` at `6b546d1c32c9f5357ea534bac268a26cc0f5abb2`), then ran `node scripts/lead-scout-push.mjs` twice against production: Run 1 → `7 inserted (201, fitScore: 100)` + `6 deduplicated (200)`; Run 2 → `0 inserted` + `13 deduplicated (200)` (`0 rejected`, `0 failed`).
- **Next Step:** Open `/signals` on `https://primal-directive-loose-ends-co.vercel.app/signals` to triage all 13 live Southeast & Midwest band opportunities and test anchor-date routing gap scoring (e.g. `Prev stop: Nashville`, `Next stop: Chicago`).

### 2026-11-27 16:38 EST — Antigravity
- **PR #280 Merged & Live (`main@d98f997`, `dpl_AV6xp6GuanJHYB9eerEAQXffe9Bx`):** Squash-merged `feat/signals-gigdrawer-ui-polish` into `main` (`d98f9977d21e39ddfed3f5ede994188a004f242f`) after green CI (`validate`, `verify`, preview deploy) and promoted `primal-directive-3u74z4nd0-loose-ends-co.vercel.app` to `https://primal-directive-loose-ends-co.vercel.app` (`[migrate] up to date.` for `0001`–`0014` on Neon Postgres `neon-cerulean-candle`).
- **Live Production Verification PASSED (Zero Extra Test Rows):** `GET /api/health` → `200` (`commit: d98f9977d21e39ddfed3f5ede994188a004f242f`), `scripts/oauth-state-smoke.mjs` (`AUTH_SMOKE_ORIGIN=https://primal-directive-loose-ends-co.vercel.app`) → `200`, `GET /signals` → `200` (5952 bytes, clean SSR HTML), and `GET /gigs` → `200` (5653 bytes, clean SSR HTML).
- **Next Step:** Open `/signals` in a signed-in browser to review the polished 3-second scannable card hierarchy, test Prev/Next anchor gap sorting + mobile responsiveness, and open a converted lead in `/gigs?gig=<id>` to verify the sticky Net Yield header and `Copy draft` button.

### 2026-11-27 16:24 EST — Antigravity
- **`/signals` UI/UX Polish (`feat/signals-gigdrawer-ui-polish`):** Rebuilt `src/routes/signals.tsx` card hierarchy for 3-second scanning (Title/Source/Corridor + `tabular-nums` Score/Gap badges top row, routing/bill metadata chips + single-line fit/action summary middle row, collapsible Details/source/payload drawer, distinct Converted/Archived visual states, per-action loading labels, and one-click empty-state filter/anchor reset).
- **`GigDrawer` Sticky Net-Yield & Ergonomics:** Added a sticky top `tabular-nums` summary header (Net Yield, Merch Gross, Break-Even Heads, Break-Even \$/Head) inside `src/components/forms.tsx` and reorganized fields into 3 scannable sections (`1. Show economics & gap context`, `2. Booking stage & readiness` pill toggles, `3. Outreach draft` with `Copied!` confirmation and human-review badge).
- **Verification & Next Step:** Verified `agent-signal.test.ts` (8/8), script tests (39/39), `typecheck`, `lint`, and `vite build`. Opened PR for owner review before merging into `main`.

### 2026-11-27 15:20 EST — Antigravity
- **PR #279 Merged & Live (`main@cf9f284`, `dpl_vYkAPKHd3YgH7f68TNQHgbrGJeg6`):** Merged `feat/routing-gap-and-net-yield` into `main`, promoted `primal-directive-ctsavhpwz-loose-ends-co.vercel.app` to `https://primal-directive-loose-ends-co.vercel.app`, and confirmed migrations `0001`–`0014` (`0014_routing_gap_and_yield.sql`) applied cleanly on Neon Postgres `neon-cerulean-candle`.
- **All Live Production Checks PASSED:** `GET /api/health` → `200` (`commit: cf9f284102d8dc368773d2838dc4f49d264325aa`), `scripts/oauth-state-smoke.mjs` → `200`, and `POST /api/intake/agent-signal` (`band-yield-check-2026-11-27`) → `201` insert + `200` deduplicated.
- **Next Step:** Open `/signals`, test anchor cities/dates (`Prev stop` / `Next stop`) + `Sort: Gap fit`, convert a Southeast band signal to a lead, and verify the live Pre-Show Net Yield & Break-Even estimator inside `/gigs?gig=<id>`.

### 2026-11-27 15:15 EST — Antigravity
- **Migration `0014` & Routing/Yield Math (`feat/routing-gap-and-net-yield`):** Added `migrations/0014_routing_gap_and_yield.sql` (`guarantee_or_split_est`, `est_attendance`, `merch_per_head_est`, `road_and_room_cost_est`, `anchor_gap_note`, `gap_fit_score`, registered in `scripts/migration-plan.test.mjs`) and pure `computeRoutingGapFit()` + `computePreShowYield()` helpers in `src/lib/agent-signal-scoring.ts`.
- **`/signals` Anchor Gap & `GigDrawer` Net Yield Estimator:** Added inline Prev/Next anchor city & date bar, Gap Fit badges/reasons, and `Sort: Gap fit` to `src/routes/signals.tsx`; wired gap & yield carryover into `convertAgentSignalToLead`; added live Pre-Show Net Yield + Break-Even Attendance/Merch estimator inside `GigDrawer` (`src/components/forms.tsx`, persisted via `app_state`).
- **Verification & Next Step:** Verified `agent-signal.test.ts` (8/8), script tests (39/39), `typecheck`, `lint`, and `vite build`. Opened Draft PR for review before merging into `main`.

### 2026-11-27 14:56 EST — Antigravity
- **Band Booking, Routing & Outreach Draft Engine (`0013`):** Added `migrations/0013_band_booking_routing.sql` (`corridor`, `bill_role`, `target_window`, `deal_type`, `booking_stage`, `epk_ready`, `tech_plot_ready`, `routing_checked`, `outreach_draft`), updated `agent-signal-scoring.ts` with corridor/bill-role boosts + tailored `buildBookingOutreachDraft()`, carried all metadata into `Convert to Lead` (`app_state` gigs), and added the Booking, Routing & Outreach Draft panel to `GigDrawer` + corridor/role/window chips on `/signals`.
- **Multi-Stream Band Discovery:** Expanded `data/lead-scout-queue.json` to 6 verified Southeast opportunities (venue bookings, tour support, regional routing, promoter bills, and 2 festival calls: Musicians Corner & Carolina Indie Fest; zero X/Twitter links) and forwarded routing/bill fields in `scripts/lead-scout-push.mjs`.
- **Verification & Next Step:** Merged to `main`, promoted Vercel production deploy (`0001`–`0013`), and verified live `/api/health` (`200`), `oauth-state-smoke.mjs` (`200`), and band signal push (`201` + `200 deduplicated`). Ready to triage and convert all 6 live band opportunities in `/signals`.

### 2026-11-27 14:43 EST — Antigravity
- **Phase 1 & 2 Reconciled & Merged:** Merged PR #275 (`0011_agent_signals_scoring.sql`) and PR #277 (`0012_agent_signals_conversion.sql` + idempotent `Convert to Lead` into `app_state` + `/gigs?gig=<id>` deep-link) onto `main` with zero migration collisions.
- **Band & Live-Music Pivot (PR #276):** Tuned `src/lib/agent-signal-scoring.ts` for bands, touring support, festivals, and regional routing; replaced B2B leads in `data/lead-scout-queue.json` with 4 verified Southeast live-music venues (zero X/Twitter URLs); updated `scripts/lead-scout-push.mjs`, `scripts/lead-scout-push.test.mjs`, and `.github/workflows/lead-scout-intake.yml`.
- **Next Step:** Verify live production deploy (`0001`–`0012`), run live double-push deduplication of band signals (`201` + `200 deduplicated`), and test **Approve → Convert to Lead → View lead** in `/signals`.

### 2026-11-27 14:25 EST — Cursor
- **Scoring & Migration 0011:** Added `migrations/0011_agent_signals_scoring.sql` (`fit_score`, `priority_tier`, `urgency`, `recommended_action`, `dedupe_fingerprint` + composite/partial indexes, registered in `scripts/migration-plan.test.mjs`) and pure deterministic scoring module `src/lib/agent-signal-scoring.ts` wired into both `POST /api/intake/agent-signal` and server-gated `src/lib/agent-signals.ts` reads.
- **`/signals` Triage Command Center:** Upgraded `src/routes/signals.tsx` with deep navy (`#0A1628`) / burnt orange (`#E25822` / `#D35400`) visual polish, status + priority filters, Highest Score (default) vs Newest sort, prominent score/urgency badges, recommended-action callouts, and single-click optimistic Approve/Archive actions with error rollback.
- **Verification & Next Step:** Verified `agent-signal.test.ts` (5/5), `migration-plan.test.mjs` (7/7), `brand-check.test.mjs` (29/29), `typecheck`, `lint`, and `vite build` on branch `feat/signals-scoring-triage`. Ready for owner review and PR merge into `main`.

### 2026-11-27 14:10 EST — Antigravity
- **Production DB & Deploy Live:** Disconnected suspended Vercel Supabase stores (`supabase-carmine-lever`, `supabase-camel-flame`), connected Neon Postgres `neon-cerulean-candle` (`Production` + `Preview`), merged PR #274 into `main` (`8629e7e`), and promoted `dpl_6pWeVE23ggCGZz3cug58Lzw7mmG7` to `primal-directive-loose-ends-co.vercel.app` (all migrations `0001`–`0010` applied).
- **All 3 Live Smoke Tests PASSED:** `GET /api/health` → `200 {"status":"ok","commit":"8629e7ef5172fede086f609779726c7b781ec248"}`; `scripts/oauth-state-smoke.mjs` → `200` (Google OAuth initiation verified); `POST /api/intake/agent-signal` (`smoke-test-2026-11-27`) → `201` insert + `200` deduplicated.
- **Next Step:** Copy `AGENT_WEBHOOK_SECRET` from local gitignored `.env.local` into your Grok bot runner and sign into `https://primal-directive-loose-ends-co.vercel.app/signals` to verify the smoke-test signal in the UI.


### 2026-12-08 20:25 EST — ChatGPT
- **Command Center de-bloat (`feat/primal-directive-brand-command-center`):** Replaced the booking marketing hero and duplicate booking-action grid with a compact Command Center header, Gmail connection action, New Gig CTA, and one starter-chip row; the conversation viewport now mounts only after the first user prompt.
- **Executive dashboard & brand refresh:** Removed the duplicate top-priority banner, replaced tall KPI cards with a compact tabular strip, added SVG lockup/mark/OG assets and a web manifest, updated theme colors and removed superseded logo files.
- **Verification & next step:** Feature branch prepared for CI review. Local `npm run typecheck`, lint, tests, and build could not run in this connector-only environment; CI must pass before merge or production promotion. A 32px PNG favicon and favicon.ico are committed; the larger 180/192/512px PNG exports are packaged separately but not yet committed.
