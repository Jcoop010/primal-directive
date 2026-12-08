import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import {
  auditShowSettlement,
  buildSettlementDisputeMemo,
  parseSquareMerchCsv,
} from "./settlement-auditor.ts";

test("auditShowSettlement verifies clean versus_net settlement with zero false positives", () => {
  const result = auditShowSettlement({
    terms: {
      formula: "versus_net",
      guarantee: 1500,
      artistSplitPct: 85,
      houseNutCap: 800,
      soundLightsCap: 300,
      maxCcFeePct: 3.5,
      maxProRoyaltyPct: 3.0,
      advanceDepositPaid: 750,
    },
    sheet: {
      grossBoxOffice: 4400,
      salesTaxDeducted: 200,
      ccFeesDeducted: 120,
      proRoyaltyDeducted: 100,
      houseNutDeducted: 800,
      soundLightsDeducted: 300,
      depositCreditedOnSheet: 750,
      // Net after tax = 4200; approved expenses = 800 + 300 + 120 + 100 = 1320;
      // divisible = 2880; 85% = 2448 (> 1500 guarantee); minus 750 deposit = 1698
      settledWalkoutPaid: 1698,
    },
  });

  assert.equal(result.isClean, true);
  assert.equal(result.findings.length, 0);
  assert.equal(result.expectedGrossArtistEarn, 2448);
  assert.equal(result.expectedBalanceAtSettlement, 1698);
  assert.equal(result.totalLeakAmount, 0);
});

test("auditShowSettlement catches all 8 deterministic settlement & Square merch leak rules", () => {
  const squareCsv = [
    "Item,Category,Qty,Gross Sales,Discounts,Net Sales,Tax,Payment Method",
    '"Tour Tee - Black",Apparel,20,"$700.00","$0.00","$700.00","$42.00",Card',
    '"Live in WV 12"" Vinyl LP",Music,15,"$450.00","$0.00","$450.00","$27.00",Cash',
    "Total,,35,$1150.00,$0.00,$1150.00,$69.00,",
  ].join("\n");

  const squareLines = parseSquareMerchCsv(squareCsv);
  assert.equal(squareLines.length, 2);
  assert.equal(squareLines[0]?.merchBucket, "soft_goods");
  assert.equal(squareLines[1]?.merchBucket, "recorded_media");

  const result = auditShowSettlement({
    terms: {
      formula: "split_point",
      guarantee: 1000,
      artistSplitPct: 80,
      houseNutCap: 500,
      soundLightsCap: 250,
      allowFacilityFeeDeduction: false,
      maxCcFeePct: 3.0,
      maxProRoyaltyPct: 2.5,
      advanceDepositPaid: 500,
      contractedWithholdingPct: 0,
      venueSoftGoodsPct: 15,
      venueRecordedMediaPct: 0,
      venueProvidesSeller: false,
    },
    sheet: {
      // Rule 3: Ticket tiers sum to $5,200 (200 * $22 + 20 * $40), sheet claims $4,900 ($300 missing)
      grossBoxOffice: 4900,
      ticketTiers: [
        { label: "GA Advance", sold: 200, price: 22 },
        { label: "DOS / VIP", sold: 20, price: 40 },
      ],
      salesTaxDeducted: 200,
      // Rule 4: Unapproved $200 facility fee + $256 CC fee (vs 3% of $5,200 = $156 -> $100 excess)
      facilityFeesDeducted: 200,
      ccFeesDeducted: 256,
      // Rule 5: PRO deducted $225 vs 2.5% of $5,000 net ($125) -> $100 overage
      proRoyaltyDeducted: 225,
      // Rule 2: House nut $750 + Sound $350 = $1,100 vs $750 cap -> $350 overage
      houseNutDeducted: 750,
      soundLightsDeducted: 350,
      // Rule 7: $150 withholding deducted with no voucher and 0% contracted
      withholdingDeducted: 150,
      withholdingVoucherProvided: false,
      // Rule 6: Sheet deducted $700 deposit when only $500 was received ($200 phantom deposit)
      depositCreditedOnSheet: 700,
      // Rule 1: Promoter only paid $1,200 walkout (far below expected split_point balance)
      settledWalkoutPaid: 1200,
      // Rule 8: Agreed merch cut = 15% of $700 tees ($105) + 0% of $450 vinyl ($0) = $105;
      // Venue took 20% of all $1,150 ($230) + $75 seller fee = $305 ($200 merch overcharge)
      venueMerchCutCharged: 230,
      venueSellerFeeCharged: 75,
    },
    squareMerchLines: squareLines,
  });

  assert.equal(result.isClean, false);
  const codes = new Set(result.findings.map((f) => f.code));
  assert.ok(codes.has("deal_formula_shortfall"), "Rule 1 expected");
  assert.ok(codes.has("over_cap_promoter_expenses"), "Rule 2 expected");
  assert.ok(codes.has("ticket_tier_box_office_mismatch"), "Rule 3 expected");
  assert.ok(codes.has("unapproved_facility_or_cc_fee_skim"), "Rule 4 expected");
  assert.ok(codes.has("pro_royalty_over_deduction"), "Rule 5 expected");
  assert.ok(codes.has("uncredited_advance_deposit"), "Rule 6 expected");
  assert.ok(codes.has("unverified_tax_withholding"), "Rule 7 expected");
  assert.ok(codes.has("merch_split_or_square_variance"), "Rule 8 expected");
  assert.equal(result.merchReconciliation?.expectedVenueMerchCut, 105);
  assert.equal(result.merchReconciliation?.actualVenueMerchCut, 305);
  assert.equal(result.merchReconciliation?.venueMerchOvercharge, 200);
  assert.ok(result.totalLeakAmount > 1500);

  const memo = buildSettlementDisputeMemo({
    artistName: "Appalachian Run",
    venue: "Mr. Smalls Theatre",
    city: "Pittsburgh, PA",
    date: "2027-03-14",
    audit: result,
  });
  assert.match(memo, /Human-Reviewed Draft/);
  assert.match(memo, /Rule #8/);
  assert.match(memo, /\$200\.00/);
});

test("migration 0018 creates RLS-protected settlement, routing, and audit-pass tables in PGlite", async () => {
  const pg = new PGlite();
  await pg.waitReady;
  try {
    for (const file of [
      "0001_auth.sql",
      "0004_automation_runs.sql",
      "0006_billing.sql",
      "0009_agent_signals.sql",
      "0010_agent_signals_approved_status.sql",
      "0011_agent_signals_scoring.sql",
      "0012_agent_signals_conversion.sql",
      "0017_security_rls_and_signal_tenancy.sql",
      "0018_settlement_auditor_corridor_billing.sql",
    ]) {
      await pg.exec(readFileSync(join(process.cwd(), "migrations", file), "utf8"));
    }

    const rls = await pg.query<{ tablename: string; rowsecurity: boolean }>(
      `select tablename, rowsecurity from pg_tables
       where schemaname = 'public'
         and tablename in ('pd_audit_passes', 'show_settlement_audits', 'corridor_routing_runs')
       order by tablename`,
    );
    assert.equal(rls.rows.length, 3);
    for (const row of rls.rows) {
      assert.equal(row.rowsecurity, true, `${row.tablename} must have RLS enabled`);
    }

    await pg.exec(
      `insert into "user"(id,name,email,"emailVerified") values('tm-1','TM','tm@example.com',true)`,
    );
    await pg.exec(
      `insert into pd_subscriptions(subscription_id,user_id,customer_id,price_id,plan,status,event_created)
       values('sub_tp','tm-1','cus_1','price_tp','tour_pro','active',1),
             ('sub_rc','tm-1','cus_1','price_rc','roster_command','active',2)`,
    );
    await pg.exec(
      `insert into pd_audit_passes(checkout_session_id,user_id,customer_id,price_id,amount_total,status,event_created)
       values('cs_ap_1','tm-1','cus_1','price_ap',29900,'paid',3)`,
    );
    const passes = await pg.query<{ amount_total: number }>(
      `select amount_total from pd_audit_passes where user_id = 'tm-1'`,
    );
    assert.equal(passes.rows[0]?.amount_total, 29900);
  } finally {
    await pg.close();
  }
});
