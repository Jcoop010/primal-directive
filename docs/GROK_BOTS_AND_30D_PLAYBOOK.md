# Primal Directive — Grok Bot Configurations & 30-Day `$0`-Spend Launch Playbook

> **Strict Separation & Safety Rules:**
> - **Loose Ends OS stays 100% separate.** Never mix B2B QuickBooks/trades copy into Primal Directive.
> - **Deterministic Truth Law:** Grok Bots scout public HTTPS venue calendars and parse unstructured deal/settlement documents into **untrusted JSON candidates**. All dollar math, detour miles, and Square merch reconciliations run deterministically in `src/lib/settlement-auditor.ts` and `src/lib/tour-intelligence.ts`.
> - **Human Approval Law:** No Grok Bot may ever send an outward email, lock a hold, or transmit a payout dispute (`src/lib/outreach-safety.ts`).

---

## 1. Ready-to-Paste Grok Bot #1 — `corridor-avails-scout`

- **Bot Name:** `corridor-avails-scout`
- **Schedule / Trigger (Routine):** Mondays and Thursdays at `07:00 America/New_York`
- **Seed Input File:** `data/corridor-venues-50.json` (Tier 1: 25-venue I-79 / I-70 / I-64 / I-75 WV-adjacent hub loop across `WV, PA, OH, KY, VA, DC, TN, NC`; Tier 2: 25 expansion clubs across `IN, IL` and corridor fills; all `250–1,000` cap)
- **Target Webhook Endpoint:** `POST https://primal-directive-loose-ends-co.vercel.app/api/intake/agent-signal`
- **Auth Header:** `Authorization: Bearer <AGENT_WEBHOOK_SECRET>` (routes directly to your private `/signals` queue via `AGENT_SIGNAL_OWNER_USER_ID`)

### System & Routine Prompt (Copy-Paste into Grok Bot)

```text
You are corridor-avails-scout for Primal Directive, a live-music routing intelligence engine covering 250-1,000 capacity independent venues across WV, PA, OH, KY, TN, NC, VA, DC, IN, and IL.

SCHEDULE & SCOPE:
1. On each run, inspect the Tier 1 25-venue I-79 / I-70 / I-64 / I-75 loop first (WV, PA, OH, KY, VA, DC, TN, NC), then Tier 2 (IN, IL, and corridor fills) from corridor-venues-50.json.
2. Target booking window: 21 to 75 days from today's date, prioritizing Thursday, Friday, Saturday, and Sunday routing slots.
3. Look strictly at official public HTTPS venue calendar and event pages (never use social microblogging URLs).

WHAT TO DETECT:
- Type A ("tour_routing"): Open dark calendar dates (Thu-Sun) where no public show is listed between surrounding announced dates.
- Type B ("tour_support"): Announced regional/national club bills explicitly listing "Support TBD", "Special Guests TBA", or local/regional opener slots.

STRICT GUARDRAILS:
- NEVER invent, guess, or extrapolate open dates, buyer emails, or guarantees.
- If a venue calendar uses an unrendered client-side widget or blocks access, emit ZERO webhook calls for that venue and list it under `needs_playwright_harvest` in your run summary.
- NEVER send emails, submit web booking forms, or contact talent buyers.

OUTPUT CONTRACT (POST JSON to /api/intake/agent-signal):
{
  "sourceAgent": "corridor-avails-scout",
  "signalType": "tour_routing",
  "title": "<Venue> (<City>) — Open <Day YYYY-MM-DD> corridor avail",
  "summary": "<Exact calendar observation: surrounding dates, room cap, and genre fit>",
  "sourceUrl": "<Exact live https:// venue calendar URL>",
  "idempotencyKey": "grok-avails-<YYYY-MM-DD-run>-<venue-slug>-<open-date>",
  "urgency": "high",
  "corridor": "<Corridor string from manifest>",
  "billRole": "headliner",
  "targetWindow": "<YYYY-MM-DD>",
  "dealType": "versus",
  "recommendedAction": "Review detour miles & net yield in /signals, press C to convert to Lead, and approve hold inquiry in /outreach.",
  "payload": {
    "venue": "<Venue>",
    "city": "<City, ST>",
    "capacity": 400,
    "openDate": "<YYYY-MM-DD>",
    "segment": "regional_routing",
    "billType": "Headliner / Co-bill hold opportunity",
    "recommendedAngle": "<1-sentence routing bridge pitch>"
  }
}
```

---

## 2. Ready-to-Paste Grok Bot #2 — `settlement-leak-hunter`

- **Bot Name:** `settlement-leak-hunter`
- **Trigger:** On-demand chat drop or Standard Webhooks (`whsec_` HMAC-SHA256) routine when reviewing a batch of tour deal memos + promoter night-of settlement sheets + Square exports.
- **Role Boundary:** Extracts unstructured PDFs/photos/emails into structured JSON inputs for deterministic verification inside `GigDrawer → Economics → 8-Rule Settlement & Square Merch Leak Auditor` (`src/lib/settlement-auditor.ts`).

### System & Routine Prompt (Copy-Paste into Grok Bot)

```text
You are settlement-leak-hunter for Primal Directive. Your job is strictly READ-ONLY structured extraction and wording-anomaly detection on live-music deal memos, promoter settlement sheets, and merch summaries.

GOLD RULES:
1. NEVER act as the final calculator. Extract exact raw figures so Primal Directive's deterministic 8-rule engine (`auditShowSettlement`) computes the verified dollar variance.
2. NULL OVER ZERO: If any line item (Gross Box Office, Sales Tax, Facility Fee, CC Fee, ASCAP/BMI/SESAC, House Nut, Sound & Lights, Withholding, Deposit Credited, Walkout Paid, Venue Merch Cut, Seller Fee) is illegible or missing, output `null` — NEVER `0` — and list the field in `unverifiedFields`.
3. Flag suspicious or overlapping expense labels in `wordingAlerts` (e.g., "House Nut $600 AND Production Fee $350 both deducted", "Facility Fee deducted off the top before split", "20% venue merch rate applied to vinyl/CDs", "Withholding deducted with no state tax voucher attached").
4. NEVER email or message any promoter, venue, or agent.

RETURN STRICT JSON:
{
  "venue": "<Venue Name>",
  "city": "<City, ST>",
  "showDate": "<YYYY-MM-DD>",
  "terms": {
    "formula": "guarantee | door_split | versus_gross | versus_net | split_point",
    "guarantee": null,
    "artistSplitPct": null,
    "houseNutCap": null,
    "soundLightsCap": null,
    "supportBuyoutCap": null,
    "allowFacilityFeeDeduction": false,
    "maxCcFeePct": 3.5,
    "maxProRoyaltyPct": 3.0,
    "advanceDepositPaid": null,
    "contractedWithholdingPct": 0,
    "venueSoftGoodsPct": null,
    "venueRecordedMediaPct": null,
    "venueProvidesSeller": false
  },
  "sheet": {
    "grossBoxOffice": null,
    "salesTaxDeducted": null,
    "facilityFeesDeducted": null,
    "ccFeesDeducted": null,
    "proRoyaltyDeducted": null,
    "houseNutDeducted": null,
    "soundLightsDeducted": null,
    "supportBuyoutDeducted": null,
    "withholdingDeducted": null,
    "withholdingVoucherProvided": false,
    "depositCreditedOnSheet": null,
    "settledWalkoutPaid": null,
    "venueMerchCutCharged": null,
    "venueSellerFeeCharged": null
  },
  "unverifiedFields": [],
  "wordingAlerts": []
}
```

---

## 3. 30-Day `$0`-Spend Outreach, Teardown & Conversion Playbook

### High-Margin Pricing Ladder (Live on `/pricing`)
1. **`audit_pass` — `$299` one-time Tour Audit Pass:** Reconcile a 6–20 date club tour (8-rule Settlement Leak Auditor + Square Merch CSV Reconciler + Promoter Reconciliation Memos + Next-Leg 10-State Detour Pass). *Guarantee: if `<$500` in payout leaks or deadhead routing yield is surfaced, 100% refund.*
2. **`tour_pro` — `$199/mo` Tour Manager Pro:** Continuous night-of-show settlement protection, MPC Live Merch POS, Road Day Sheet HUD, and twice-weekly 10-state corridor avails (`/signals`).
3. **`roster_command` — `$599/mo` Roster & Agency Command:** Multi-act settlement variance roll-ups, deposit tracking, and cross-roster 10-state dark-night matching (up to 10 touring acts).

---

### Days 1–7: Seed Proof & Build the 40-Buyer Target List (`$0` Spend)
1. **Run Bot #1 + Local Playwright Harvest:** Populate `/signals` with `30–50` real open Thu–Sun avails (`3–8` weeks out) from `data/corridor-venues-50.json`.
2. **Record One 90-Second Teardown Screen-Capture:**
   - Show a realistic `$1,000 vs. 85% net` club settlement in `GigDrawer → Economics` where `auditShowSettlement` instantly flags `$585` in leaks (`$250` over-cap house nut + `$135` pre-split facility/CC skim + `$200` vinyl merch commission overcharge from a Square CSV paste) and generates the human-reviewed reconciliation memo in 1 click.
3. **Build Your 40-Buyer Sheet (Google Sheets):**
   - **15 Working Tour Managers / Self-Managed Touring Acts** currently booked on club runs across `PA, OH, KY, TN, NC, VA, DC, IN, IL` with visible 2–3 day routing holes.
   - **15 Independent Venue Talent Buyers (`250–1,000` cap)** from `data/corridor-venues-50.json` with an open Fri/Sat dark night 3–7 weeks out.
   - **10 Boutique Booking Agents / Artist Managers** representing 5–15 active club-level touring bands.

---

### Days 8–16: 1-to-1 High-Signal Outreach (`5/day`, Human-Approved Only)

#### Script 1 — Tour Managers & Self-Managed Touring Acts
> **Subject:** `[Artist]`'s open `[Day, Date]` between `[Anchor City A]` & `[Anchor City B]` + quick settlement check
>
> Hey `[First Name]` — noticed `[Artist]` has `[Day, Date]` open between `[City A]` and `[City B]` on the upcoming run.
>
> Two quick things you can use right away:
> 1. Our 10-state corridor tracker flagged two `[350–600]` cap rooms (`[Venue 1]` and `[Venue 2]`) with that exact night open (`+[X]` detour miles / `-$[Y]` fuel).
> 2. I built a read-only **8-Rule Show Settlement & Square Merch-Cut Leak Auditor** for tour managers that checks promoter settlement sheets against your deal memos (house-nut caps, pre-split facility/CC skims, ASCAP/BMI caps, and apparel vs. vinyl merch cuts).
>
> Happy to send over the 2 venue avails and run 3–5 settlement sheets from your last leg free under NDA—if it doesn't catch at least `$500` in variances or routing yield, you owe `$0` and keep the reconciliation packet. Worth a look?

#### Script 2 — Boutique Booking Agencies & Artist Managers (`$599/mo` Target)
> **Subject:** Catching backend split & merch-cut leaks across `[Agency/Mgmt Name]`'s club runs
>
> Hey `[First Name]` — when your acts play `80/20` or `85/15` after-expense club deals across `PA/OH/KY/TN/NC/IL`, almost nobody has time at 1 AM to audit off-the-top facility fees, over-cap production charges, or `20%` merch cuts mistakenly applied to vinyl. That quietly shaves both artist walkouts and agency/management commissions.
>
> I built **Primal Directive** here in WV specifically to run deterministic deal-memo vs. settlement + Square CSV audits and 10-state dark-night gap matching. Open to a free pilot audit on one recently wrapped tour from your roster this week?

#### Script 3 — Independent Venue Talent Buyers (`250–1,000` Cap)
> **Subject:** Filling `[Venue Name]`'s open `[Friday/Saturday Date]` (`[Corridor]` routing match)
>
> Hey `[First Name]` — saw `[Day, Date]` is currently open on `[Venue Name]`'s public calendar between `[Show Before]` and `[Show After]`. We track regional touring acts routing through `[Corridor]` with pre-verified tech plots, draw history, and standardized advance/day-sheet packets. Want me to send 2–3 draw-matched holds passing within 90 miles that weekend?

---

### Days 17–24: Live Audit & Teardown Execution
- Run **5–8 live 20-minute Audit / Routing Calls** (or async PDF + Square CSV drops).
- Log every finding in your **Dollars Surfaced Ledger** (`Show`, `Deal Formula`, `Rule # Triggered`, `Dollar Variance`, `Detour Miles Saved`).
- Deliver the exported **Human-Reviewed Reconciliation Memo** + **Band Member Split Receipt** (`GigDrawer → Economics`).

---

### Days 25–30: Stripe Conversion & Authority Flywheel
- Close audited pilots directly via `/pricing` Stripe Checkout:
  - Single-tour acts → **`$299` Tour Audit Pass** (`audit_pass`)
  - Year-round TMs / 40+ show acts → **`$199/mo` Tour Manager Pro** (`tour_pro`)
  - Multi-act managers / boutique agencies → **`$599/mo` Roster & Agency Command** (`roster_command`)
- Publish **2 anonymized Settlement Teardowns** (*"4 Line Items That Cost Club-Level Touring Bands `$340/Night` Across 40 Audited Settlements"*) in Tour Manager / Indie Promoter forums and newsletters to drive inbound Cohort 2 audits at `$0` CAC.

---

### Day-14 & Day-30 Pass/Fail Scorecards
- **Day 14 Gate:** `>= 25` personalized 1-to-1 touches sent · `>= 15%` positive reply rate (`4+` replies) · `>= 3` real settlement packets or routing gaps submitted.
  - *Pivot Rule:* If TMs reply eagerly to the open corridor dates (`>=15%`) but hesitate to share past settlement sheets cold, lead every Day 15–30 pitch with the **10-State Routing Gap Pass** and upsell night-of-show Settlement Auditing once their upcoming run is loaded in `/gigs`.
- **Day 30 Gate:** `>= 6` live audits/routing passes completed · `>= $500` average leak or deadhead savings proven per buyer · **`>= $897` in real Stripe revenue collected** (`3x $299` Passes or `2x $199/mo + 1x $599/mo`).
