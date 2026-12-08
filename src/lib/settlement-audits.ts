import { createServerFn } from "@tanstack/react-start";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { authMiddleware } from "./auth/middleware";
import { getSql } from "./db";
import {
  auditShowSettlement,
  parseSquareMerchCsv,
  SETTLEMENT_DEAL_FORMULAS,
  type ContractDealTerms,
  type PromoterSettlementSheet,
  type SettlementAuditResult,
} from "./settlement-auditor";

const ticketTierSchema = z.object({
  label: z.string().trim().min(1).max(80),
  sold: z.number().min(0),
  price: z.number().min(0),
});

const dealTermsSchema = z.object({
  formula: z.enum(SETTLEMENT_DEAL_FORMULAS),
  guarantee: z.number().min(0),
  artistSplitPct: z.number().min(0).max(100),
  explicitSplitPoint: z.number().min(0).optional(),
  salesTaxPct: z.number().min(0).max(30).optional(),
  houseNutCap: z.number().min(0).optional(),
  soundLightsCap: z.number().min(0).optional(),
  supportBuyoutCap: z.number().min(0).optional(),
  totalExpenseCap: z.number().min(0).optional(),
  allowFacilityFeeDeduction: z.boolean().optional(),
  maxCcFeePct: z.number().min(0).max(20).optional(),
  maxProRoyaltyPct: z.number().min(0).max(20).optional(),
  advanceDepositPaid: z.number().min(0).optional(),
  contractedWithholdingPct: z.number().min(0).max(50).optional(),
  venueSoftGoodsPct: z.number().min(0).max(50).optional(),
  venueRecordedMediaPct: z.number().min(0).max(50).optional(),
  venueProvidesSeller: z.boolean().optional(),
  venueSellerFeeCap: z.number().min(0).optional(),
  merchBuyoutFlat: z.number().min(0).optional(),
});

const settlementSheetSchema = z.object({
  grossBoxOffice: z.number().min(0),
  salesTaxDeducted: z.number().min(0).optional(),
  ticketTiers: z.array(ticketTierSchema).max(20).optional(),
  paidAttendance: z.number().min(0).optional(),
  compTickets: z.number().min(0).optional(),
  facilityFeesDeducted: z.number().min(0).optional(),
  ccFeesDeducted: z.number().min(0).optional(),
  proRoyaltyDeducted: z.number().min(0).optional(),
  houseNutDeducted: z.number().min(0).optional(),
  soundLightsDeducted: z.number().min(0).optional(),
  supportBuyoutDeducted: z.number().min(0).optional(),
  otherExpensesDeducted: z.number().min(0).optional(),
  withholdingDeducted: z.number().min(0).optional(),
  withholdingVoucherProvided: z.boolean().optional(),
  depositCreditedOnSheet: z.number().min(0).optional(),
  settledWalkoutPaid: z.number().min(0),
  venueMerchCutCharged: z.number().min(0).optional(),
  venueSellerFeeCharged: z.number().min(0).optional(),
  venueReportedMerchNet: z.number().min(0).optional(),
});

const saveAuditSchema = z.object({
  gigId: z.string().trim().min(1).max(128),
  venue: z.string().trim().min(1).max(200),
  city: z.string().trim().max(120).optional(),
  showDate: z.string().trim().max(40).optional(),
  terms: dealTermsSchema,
  sheet: settlementSheetSchema,
  squareCsvText: z.string().max(250_000).optional(),
  status: z.enum(["draft", "verified", "dispute_ready", "resolved"]).optional(),
});

export interface SavedShowSettlementAudit {
  id: string;
  gigId: string;
  venue: string;
  city: string | null;
  showDate: string | null;
  dealFormula: ContractDealTerms["formula"];
  terms: ContractDealTerms;
  sheet: PromoterSettlementSheet;
  audit: SettlementAuditResult;
  status: "draft" | "verified" | "dispute_ready" | "resolved";
  updatedAt: string;
}

export const saveShowSettlementAudit = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((raw: unknown) => saveAuditSchema.parse(raw))
  .handler(async ({ data, context }): Promise<{ record: SavedShowSettlementAudit }> => {
    const squareLines = data.squareCsvText ? parseSquareMerchCsv(data.squareCsvText) : [];
    const audit = auditShowSettlement({
      terms: data.terms,
      sheet: data.sheet,
      squareMerchLines: squareLines,
    });
    const sql = await getSql();
    const id = randomUUID();
    const status = data.status ?? (audit.isClean ? "verified" : "dispute_ready");
    const rows = await sql.query<{ id: string; updated_at: string | Date }>(
      `insert into public.show_settlement_audits (
         id, user_id, gig_id, venue, city, show_date, deal_formula,
         deal_terms, settlement_actuals, merch_reconciliation, findings,
         expected_payout, settled_payout, payout_variance, merch_variance, total_leak_amount, status, updated_at
       ) values (
         $1, $2, $3, $4, $5, $6, $7,
         $8::jsonb, $9::jsonb, $10::jsonb, $11::jsonb,
         $12, $13, $14, $15, $16, $17, now()
       )
       on conflict (user_id, gig_id) do update set
         venue = excluded.venue,
         city = excluded.city,
         show_date = excluded.show_date,
         deal_formula = excluded.deal_formula,
         deal_terms = excluded.deal_terms,
         settlement_actuals = excluded.settlement_actuals,
         merch_reconciliation = excluded.merch_reconciliation,
         findings = excluded.findings,
         expected_payout = excluded.expected_payout,
         settled_payout = excluded.settled_payout,
         payout_variance = excluded.payout_variance,
         merch_variance = excluded.merch_variance,
         total_leak_amount = excluded.total_leak_amount,
         status = excluded.status,
         updated_at = now()
       returning id, updated_at`,
      [
        id,
        context.userId,
        data.gigId,
        data.venue,
        data.city ?? null,
        data.showDate ?? null,
        data.terms.formula,
        JSON.stringify(data.terms),
        JSON.stringify(data.sheet),
        JSON.stringify(audit.merchReconciliation ?? {}),
        JSON.stringify(audit.findings),
        audit.expectedBalanceAtSettlement,
        audit.settledWalkoutPaid,
        audit.payoutVariance,
        audit.merchVariance,
        audit.totalLeakAmount,
        status,
      ],
    );

    const saved = rows[0];
    return {
      record: {
        id: saved?.id ?? id,
        gigId: data.gigId,
        venue: data.venue,
        city: data.city ?? null,
        showDate: data.showDate ?? null,
        dealFormula: data.terms.formula,
        terms: data.terms,
        sheet: data.sheet,
        audit,
        status,
        updatedAt: saved?.updated_at ? new Date(saved.updated_at).toISOString() : new Date().toISOString(),
      },
    };
  });
