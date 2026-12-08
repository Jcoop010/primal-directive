/**
 * Deterministic Show Settlement Leak Auditor & Square Merch CSV Reconciler.
 *
 * Strictly pure TypeScript math — zero LLM calls, zero floating-point drift,
 * and human-in-the-loop framing on every reconciliation memo.
 */

export const SETTLEMENT_DEAL_FORMULAS = [
  "guarantee",
  "door_split",
  "versus_gross",
  "versus_net",
  "split_point",
] as const;

export type SettlementDealFormula = (typeof SETTLEMENT_DEAL_FORMULAS)[number];

export type SettlementLeakCode =
  | "deal_formula_shortfall"
  | "over_cap_promoter_expenses"
  | "ticket_tier_box_office_mismatch"
  | "unapproved_facility_or_cc_fee_skim"
  | "pro_royalty_over_deduction"
  | "uncredited_advance_deposit"
  | "unverified_tax_withholding"
  | "merch_split_or_square_variance";

export type SettlementLeakSeverity = "high" | "medium";

export interface TicketTierLine {
  label: string;
  sold: number;
  price: number;
}

export interface ContractDealTerms {
  formula: SettlementDealFormula;
  guarantee: number;
  /** Percentage going to artist (e.g. 80 for 80/20, 85 for 85/15). */
  artistSplitPct: number;
  /** Optional explicit split point; defaults to guarantee + approved expenses for split_point deals. */
  explicitSplitPoint?: number;
  salesTaxPct?: number;
  houseNutCap?: number;
  soundLightsCap?: number;
  supportBuyoutCap?: number;
  totalExpenseCap?: number;
  allowFacilityFeeDeduction?: boolean;
  maxCcFeePct?: number;
  maxProRoyaltyPct?: number;
  advanceDepositPaid?: number;
  contractedWithholdingPct?: number;
  /** Merch terms: venue cut % on apparel/soft goods vs. vinyl/CD recorded media. */
  venueSoftGoodsPct?: number;
  venueRecordedMediaPct?: number;
  venueProvidesSeller?: boolean;
  venueSellerFeeCap?: number;
  merchBuyoutFlat?: number;
}

export interface PromoterSettlementSheet {
  grossBoxOffice: number;
  salesTaxDeducted?: number;
  ticketTiers?: readonly TicketTierLine[];
  paidAttendance?: number;
  compTickets?: number;
  facilityFeesDeducted?: number;
  ccFeesDeducted?: number;
  proRoyaltyDeducted?: number;
  houseNutDeducted?: number;
  soundLightsDeducted?: number;
  supportBuyoutDeducted?: number;
  otherExpensesDeducted?: number;
  withholdingDeducted?: number;
  withholdingVoucherProvided?: boolean;
  depositCreditedOnSheet?: number;
  /** Actual cash/check/wire balance paid to artist at settlement (excluding earlier deposit). */
  settledWalkoutPaid: number;
  /** Venue merch cut retained/charged by venue on settlement night. */
  venueMerchCutCharged?: number;
  venueSellerFeeCharged?: number;
  venueReportedMerchNet?: number;
}

export interface SquareMerchLine {
  item: string;
  category: string;
  quantity: number;
  grossSales: number;
  discounts: number;
  netSales: number;
  tax: number;
  paymentMethod: "card" | "cash" | "other";
  merchBucket: "recorded_media" | "soft_goods";
}

export interface SquareMerchReconciliation {
  lineCount: number;
  totalUnits: number;
  grossSales: number;
  discounts: number;
  netSales: number;
  taxCollected: number;
  cardNetSales: number;
  cashNetSales: number;
  softGoodsNetSales: number;
  recordedMediaNetSales: number;
  expectedVenueMerchCut: number;
  actualVenueMerchCut: number;
  venueMerchOvercharge: number;
  reportedMerchDiscrepancy: number;
  totalMerchLeak: number;
}

export interface SettlementLeakFinding {
  code: SettlementLeakCode;
  ruleNumber: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  severity: SettlementLeakSeverity;
  title: string;
  leakAmount: number;
  contractReference: string;
  settledReference: string;
  recommendation: string;
}

export interface SettlementAuditResult {
  formula: SettlementDealFormula;
  ticketTierComputedGross: number | null;
  effectiveGrossBoxOffice: number;
  netBoxOfficeAfterTax: number;
  approvedPromoterExpenses: number;
  claimedPromoterExpenses: number;
  expenseOverage: number;
  expectedGrossArtistEarn: number;
  approvedWithholding: number;
  expectedBalanceAtSettlement: number;
  settledWalkoutPaid: number;
  payoutVariance: number;
  merchReconciliation: SquareMerchReconciliation | null;
  merchVariance: number;
  findings: SettlementLeakFinding[];
  totalLeakAmount: number;
  isClean: boolean;
}

function roundCents(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

function nonNeg(value?: number | null): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return 0;
  return roundCents(value);
}

function clampPct(value: number | undefined, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(100, value));
}

const RECORDED_MEDIA_PATTERN =
  /\b(vinyl|lp|12"|7"|cd|compact\s*disc|cassette|tape|record|album\s*lp|ep\s*cd)\b/i;

export function classifyMerchBucket(item: string, category = ""): "recorded_media" | "soft_goods" {
  const combined = `${item} ${category}`;
  return RECORDED_MEDIA_PATTERN.test(combined) ? "recorded_media" : "soft_goods";
}

function parseCsvRow(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function parseMoneyCell(raw?: string): number {
  if (!raw) return 0;
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  const isParenNeg = /^\(.*\)$/.test(trimmed);
  const cleaned = trimmed.replace(/[^0-9.-]/g, "");
  if (!cleaned) return 0;
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed)) return 0;
  return roundCents(isParenNeg ? -Math.abs(parsed) : parsed);
}

/**
 * Deterministic Square Item Sales / Transactions CSV parser.
 * Accepts standard Square headers (`Item`, `Category`, `Qty`, `Gross Sales`,
 * `Discounts`, `Net Sales`, `Tax`, `Payment Method` / `Tender` / `Card` / `Cash`).
 */
export function parseSquareMerchCsv(csvText: string): SquareMerchLine[] {
  const rawLines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (rawLines.length < 2) return [];

  const headers = parseCsvRow(rawLines[0]).map((h) => h.toLowerCase().replace(/\s+/g, " ").trim());
  const idx = (candidates: readonly string[]) =>
    headers.findIndex((h) => candidates.some((c) => h === c || h.includes(c)));

  const itemIdx = idx(["item", "product name", "description", "sku"]);
  const catIdx = idx(["category", "itemization"]);
  const qtyIdx = idx(["qty", "quantity", "units sold", "count"]);
  const grossIdx = idx(["gross sales", "gross", "price"]);
  const discIdx = idx(["discounts", "discount"]);
  const netIdx = idx(["net sales", "net total", "net"]);
  const taxIdx = idx(["tax", "sales tax"]);
  const tenderIdx = idx(["payment method", "tender", "payment type", "source"]);

  if (itemIdx === -1 && grossIdx === -1 && netIdx === -1) {
    return [];
  }

  const lines: SquareMerchLine[] = [];
  for (let r = 1; r < rawLines.length; r += 1) {
    const row = parseCsvRow(rawLines[r]);
    const item = (itemIdx >= 0 ? row[itemIdx] : "")?.trim() || "Merch Item";
    if (/^(total|summary|grand total)$/i.test(item)) continue;

    const category = (catIdx >= 0 ? row[catIdx] : "")?.trim() || "";
    const qtyRaw = qtyIdx >= 0 ? Number(row[qtyIdx]?.replace(/[^0-9.-]/g, "")) : 1;
    const quantity = Number.isFinite(qtyRaw) && qtyRaw > 0 ? Math.round(qtyRaw) : 1;
    const gross = grossIdx >= 0 ? Math.max(0, parseMoneyCell(row[grossIdx])) : 0;
    const discounts = discIdx >= 0 ? Math.abs(parseMoneyCell(row[discIdx])) : 0;
    const computedNet = Math.max(0, roundCents(gross - discounts));
    const netSales =
      netIdx >= 0 && row[netIdx]?.trim()
        ? Math.max(0, parseMoneyCell(row[netIdx]))
        : computedNet;
    const grossSales = gross > 0 ? gross : roundCents(netSales + discounts);
    if (grossSales === 0 && netSales === 0) continue;

    const tax = taxIdx >= 0 ? Math.max(0, parseMoneyCell(row[taxIdx])) : 0;
    const rawTender = (tenderIdx >= 0 ? row[tenderIdx] : "")?.toLowerCase() ?? "";
    const paymentMethod: "card" | "cash" | "other" = rawTender.includes("cash")
      ? "cash"
      : rawTender.includes("card") || rawTender.includes("credit") || rawTender.includes("tap") || rawTender === ""
        ? "card"
        : "other";

    lines.push({
      item,
      category,
      quantity,
      grossSales,
      discounts,
      netSales,
      tax,
      paymentMethod,
      merchBucket: classifyMerchBucket(item, category),
    });
  }
  return lines;
}

export function reconcileSquareMerch(
  lines: readonly SquareMerchLine[],
  terms: Pick<
    ContractDealTerms,
    | "venueSoftGoodsPct"
    | "venueRecordedMediaPct"
    | "venueProvidesSeller"
    | "venueSellerFeeCap"
    | "merchBuyoutFlat"
  >,
  sheet: Pick<
    PromoterSettlementSheet,
    "venueMerchCutCharged" | "venueSellerFeeCharged" | "venueReportedMerchNet"
  >,
): SquareMerchReconciliation {
  let totalUnits = 0;
  let grossSales = 0;
  let discounts = 0;
  let netSales = 0;
  let taxCollected = 0;
  let cardNetSales = 0;
  let cashNetSales = 0;
  let softGoodsNetSales = 0;
  let recordedMediaNetSales = 0;

  for (const line of lines) {
    totalUnits += line.quantity;
    grossSales = roundCents(grossSales + line.grossSales);
    discounts = roundCents(discounts + line.discounts);
    netSales = roundCents(netSales + line.netSales);
    taxCollected = roundCents(taxCollected + line.tax);
    if (line.paymentMethod === "cash") {
      cashNetSales = roundCents(cashNetSales + line.netSales);
    } else {
      cardNetSales = roundCents(cardNetSales + line.netSales);
    }
    if (line.merchBucket === "recorded_media") {
      recordedMediaNetSales = roundCents(recordedMediaNetSales + line.netSales);
    } else {
      softGoodsNetSales = roundCents(softGoodsNetSales + line.netSales);
    }
  }

  const softPct = clampPct(terms.venueSoftGoodsPct, 0);
  const mediaPct = clampPct(terms.venueRecordedMediaPct, 0);
  const sellerAllowed = Boolean(terms.venueProvidesSeller);
  const sellerCap = sellerAllowed ? nonNeg(terms.venueSellerFeeCap) : 0;
  const flatBuyout = nonNeg(terms.merchBuyoutFlat);

  const pctCut = roundCents(
    (softGoodsNetSales * softPct) / 100 + (recordedMediaNetSales * mediaPct) / 100,
  );
  const expectedBaseCut = flatBuyout > 0 ? flatBuyout : pctCut;
  const actualSellerFee = nonNeg(sheet.venueSellerFeeCharged);
  const allowedSellerFee = sellerAllowed
    ? sellerCap > 0
      ? Math.min(actualSellerFee, sellerCap)
      : actualSellerFee
    : 0;
  const expectedVenueMerchCut = roundCents(expectedBaseCut + allowedSellerFee);
  const actualVenueMerchCut = roundCents(nonNeg(sheet.venueMerchCutCharged) + actualSellerFee);

  const venueMerchOvercharge = Math.max(0, roundCents(actualVenueMerchCut - expectedVenueMerchCut));
  const reportedMerchDiscrepancy =
    typeof sheet.venueReportedMerchNet === "number" &&
    Number.isFinite(sheet.venueReportedMerchNet) &&
    netSales > 0
      ? Math.max(0, roundCents(netSales - sheet.venueReportedMerchNet))
      : 0;

  return {
    lineCount: lines.length,
    totalUnits,
    grossSales,
    discounts,
    netSales,
    taxCollected,
    cardNetSales,
    cashNetSales,
    softGoodsNetSales,
    recordedMediaNetSales,
    expectedVenueMerchCut,
    actualVenueMerchCut,
    venueMerchOvercharge,
    reportedMerchDiscrepancy,
    totalMerchLeak: roundCents(venueMerchOvercharge + reportedMerchDiscrepancy),
  };
}

/**
 * Core 8-Rule Deterministic Show Settlement Leak Auditor.
 */
export function auditShowSettlement(input: {
  terms: ContractDealTerms;
  sheet: PromoterSettlementSheet;
  squareMerchLines?: readonly SquareMerchLine[];
}): SettlementAuditResult {
  const { terms, sheet, squareMerchLines } = input;
  const findings: SettlementLeakFinding[] = [];
  const artistRatio = clampPct(terms.artistSplitPct, 80) / 100;

  // Rule 3: Ticket tier gross vs. reported box office mismatch
  const tierGross =
    sheet.ticketTiers && sheet.ticketTiers.length > 0
      ? roundCents(
          sheet.ticketTiers.reduce(
            (sum, tier) => sum + Math.max(0, tier.sold) * Math.max(0, tier.price),
            0,
          ),
        )
      : null;

  const reportedGross = nonNeg(sheet.grossBoxOffice);
  const tierShortfall =
    tierGross !== null && tierGross > reportedGross + 0.5
      ? roundCents(tierGross - reportedGross)
      : 0;

  if (tierShortfall > 0) {
    const impactFactor = terms.formula === "guarantee" ? 0 : artistRatio;
    const leak = roundCents(tierShortfall * (impactFactor > 0 ? impactFactor : 1));
    findings.push({
      code: "ticket_tier_box_office_mismatch",
      ruleNumber: 3,
      severity: "high",
      title: "Ticket-tier gross exceeds settlement box office",
      leakAmount: leak,
      contractReference: `Itemized ticket tiers sum to $${tierGross!.toFixed(2)}`,
      settledReference: `Settlement sheet reported $${reportedGross.toFixed(2)} gross`,
      recommendation:
        "Request the ticketing drop/audit report by price tier (advance vs. day-of-show walkup and VIP upgrades).",
    });
  }

  const effectiveGrossBoxOffice = tierGross !== null ? Math.max(reportedGross, tierGross) : reportedGross;
  const contractedTax =
    typeof terms.salesTaxPct === "number" && terms.salesTaxPct > 0
      ? roundCents(effectiveGrossBoxOffice - effectiveGrossBoxOffice / (1 + terms.salesTaxPct / 100))
      : nonNeg(sheet.salesTaxDeducted);
  const taxToDeduct =
    typeof sheet.salesTaxDeducted === "number" ? nonNeg(sheet.salesTaxDeducted) : contractedTax;
  const netBoxOfficeAfterTax = Math.max(0, roundCents(effectiveGrossBoxOffice - taxToDeduct));

  // Rule 4: Pre-split facility fee & credit-card fee skims
  const facilityClaimed = nonNeg(sheet.facilityFeesDeducted);
  const allowedFacility = terms.allowFacilityFeeDeduction ? facilityClaimed : 0;
  const facilitySkim = Math.max(0, roundCents(facilityClaimed - allowedFacility));

  const ccClaimed = nonNeg(sheet.ccFeesDeducted);
  const maxCcPct = clampPct(terms.maxCcFeePct, 3.5);
  const maxAllowedCc = roundCents((effectiveGrossBoxOffice * maxCcPct) / 100);
  const ccSkim = Math.max(0, roundCents(ccClaimed - maxAllowedCc));
  const feeSkimTotal = roundCents(facilitySkim + ccSkim);

  if (feeSkimTotal > 0.5) {
    const artistFeeImpact =
      terms.formula === "guarantee" ? 0 : roundCents(feeSkimTotal * artistRatio);
    if (artistFeeImpact > 0.5 || terms.formula !== "guarantee") {
      findings.push({
        code: "unapproved_facility_or_cc_fee_skim",
        ruleNumber: 4,
        severity: artistFeeImpact >= 100 ? "high" : "medium",
        title: "Unapproved facility or excess credit-card fee deduction",
        leakAmount: artistFeeImpact > 0 ? artistFeeImpact : feeSkimTotal,
        contractReference: `${terms.allowFacilityFeeDeduction ? "Facility fee allowed" : "No pre-split facility fee"} · CC fee cap ${maxCcPct.toFixed(1)}% ($${maxAllowedCc.toFixed(2)})`,
        settledReference: `Deducted $${facilityClaimed.toFixed(2)} facility + $${ccClaimed.toFixed(2)} CC fees`,
        recommendation:
          "Remove venue-retained facility fees from off-the-top deductions and cap card fees at actual merchant rate.",
      });
    }
  }

  // Rule 5: Performing Rights (ASCAP / BMI / SESAC) over-deduction
  const proClaimed = nonNeg(sheet.proRoyaltyDeducted);
  const maxProPct = clampPct(terms.maxProRoyaltyPct, 3.0);
  const maxAllowedPro = roundCents((netBoxOfficeAfterTax * maxProPct) / 100);
  const proOverage = Math.max(0, roundCents(proClaimed - maxAllowedPro));

  if (proOverage > 0.5 && terms.formula !== "guarantee") {
    const proLeak = roundCents(proOverage * artistRatio);
    findings.push({
      code: "pro_royalty_over_deduction",
      ruleNumber: 5,
      severity: "medium",
      title: "ASCAP/BMI/SESAC deduction exceeds statutory/contract cap",
      leakAmount: proLeak,
      contractReference: `Max ${maxProPct.toFixed(2)}% of net box office ($${maxAllowedPro.toFixed(2)})`,
      settledReference: `Settlement deducted $${proClaimed.toFixed(2)}`,
      recommendation:
        "Verify PRO tariff rate applied only to paid admissions net of tax (excluding gratis/comp tickets).",
    });
  }

  // Rule 2: Over-cap promoter expenses / house-nut padding
  const houseClaimed = nonNeg(sheet.houseNutDeducted);
  const soundClaimed = nonNeg(sheet.soundLightsDeducted);
  const supportClaimed = nonNeg(sheet.supportBuyoutDeducted);
  const otherClaimed = nonNeg(sheet.otherExpensesDeducted);

  const approvedHouse =
    typeof terms.houseNutCap === "number" ? Math.min(houseClaimed, nonNeg(terms.houseNutCap)) : houseClaimed;
  const approvedSound =
    typeof terms.soundLightsCap === "number"
      ? Math.min(soundClaimed, nonNeg(terms.soundLightsCap))
      : soundClaimed;
  const approvedSupport =
    typeof terms.supportBuyoutCap === "number"
      ? Math.min(supportClaimed, nonNeg(terms.supportBuyoutCap))
      : supportClaimed;
  let approvedCoreExpenses = roundCents(approvedHouse + approvedSound + approvedSupport + otherClaimed);
  if (typeof terms.totalExpenseCap === "number") {
    approvedCoreExpenses = Math.min(approvedCoreExpenses, nonNeg(terms.totalExpenseCap));
  }

  const claimedCoreExpenses = roundCents(houseClaimed + soundClaimed + supportClaimed + otherClaimed);
  const expenseOverage = Math.max(0, roundCents(claimedCoreExpenses - approvedCoreExpenses));

  if (expenseOverage > 0.5 && (terms.formula === "versus_net" || terms.formula === "split_point" || terms.formula === "door_split")) {
    const expenseLeak = roundCents(expenseOverage * artistRatio);
    findings.push({
      code: "over_cap_promoter_expenses",
      ruleNumber: 2,
      severity: expenseLeak >= 100 ? "high" : "medium",
      title: "Promoter expenses exceed contracted advance caps",
      leakAmount: expenseLeak,
      contractReference: `Approved expense cap total $${approvedCoreExpenses.toFixed(2)}`,
      settledReference: `Settlement deducted $${claimedCoreExpenses.toFixed(2)} ($${expenseOverage.toFixed(2)} over cap)`,
      recommendation:
        "Cap house nut, production/sound/lights, and support deductions at the signed deal memo limits.",
    });
  }

  const approvedOffTopFees = roundCents(
    allowedFacility + Math.min(ccClaimed, maxAllowedCc) + Math.min(proClaimed, maxAllowedPro),
  );
  const approvedPromoterExpenses = roundCents(approvedCoreExpenses + approvedOffTopFees);
  const claimedPromoterExpenses = roundCents(
    claimedCoreExpenses + facilityClaimed + ccClaimed + proClaimed,
  );

  // Compute expected gross artist earnings under the contracted deal formula
  const guarantee = nonNeg(terms.guarantee);
  let expectedGrossArtistEarn = 0;

  switch (terms.formula) {
    case "guarantee": {
      expectedGrossArtistEarn = guarantee;
      break;
    }
    case "door_split": {
      const divisible = Math.max(0, roundCents(netBoxOfficeAfterTax - approvedPromoterExpenses));
      expectedGrossArtistEarn = roundCents(divisible * artistRatio);
      break;
    }
    case "versus_gross": {
      const grossAfterOffTop = Math.max(0, roundCents(netBoxOfficeAfterTax - approvedOffTopFees));
      expectedGrossArtistEarn = Math.max(guarantee, roundCents(grossAfterOffTop * artistRatio));
      break;
    }
    case "versus_net": {
      const netDivisible = Math.max(0, roundCents(netBoxOfficeAfterTax - approvedPromoterExpenses));
      expectedGrossArtistEarn = Math.max(guarantee, roundCents(netDivisible * artistRatio));
      break;
    }
    case "split_point": {
      const splitPoint =
        typeof terms.explicitSplitPoint === "number" && terms.explicitSplitPoint > 0
          ? nonNeg(terms.explicitSplitPoint)
          : roundCents(guarantee + approvedPromoterExpenses);
      const overagePool = Math.max(0, roundCents(netBoxOfficeAfterTax - splitPoint));
      expectedGrossArtistEarn = roundCents(guarantee + overagePool * artistRatio);
      break;
    }
  }

  // Rule 7: Tax withholding verification
  const withholdingClaimed = nonNeg(sheet.withholdingDeducted);
  const contractedWithholdingPct = clampPct(terms.contractedWithholdingPct, 0);
  const voucherProvided = Boolean(sheet.withholdingVoucherProvided);
  const maxContractedWithholding = roundCents(
    (expectedGrossArtistEarn * contractedWithholdingPct) / 100,
  );
  const approvedWithholding =
    contractedWithholdingPct > 0 && voucherProvided
      ? Math.min(withholdingClaimed, maxContractedWithholding)
      : 0;
  const withholdingLeak = Math.max(0, roundCents(withholdingClaimed - approvedWithholding));

  if (withholdingLeak > 0.5) {
    findings.push({
      code: "unverified_tax_withholding",
      ruleNumber: 7,
      severity: "high",
      title: voucherProvided
        ? "Tax withholding exceeds statutory/contracted percentage"
        : "Tax withholding deducted without tax voucher/certificate",
      leakAmount: withholdingLeak,
      contractReference:
        contractedWithholdingPct > 0
          ? `${contractedWithholdingPct}% max withholding ($${maxContractedWithholding.toFixed(2)}) with official voucher`
          : "0% withholding specified in deal memo",
      settledReference: `Deducted $${withholdingClaimed.toFixed(2)} (voucher provided: ${voucherProvided ? "yes" : "no"})`,
      recommendation:
        "Require the official state/non-resident withholding voucher (e.g., Form 592-B) before releasing deduction, or remit full gross.",
    });
  }

  // Rule 6: Advance deposit credit reconciliation
  const depositPaid = nonNeg(terms.advanceDepositPaid);
  const depositCredited =
    typeof sheet.depositCreditedOnSheet === "number"
      ? nonNeg(sheet.depositCreditedOnSheet)
      : depositPaid;
  // If promoter deducted a larger "deposit already paid" on the sheet than the band/agency actually received:
  const phantomDepositDeduction = Math.max(0, roundCents(depositCredited - depositPaid));

  if (phantomDepositDeduction > 0.5) {
    findings.push({
      code: "uncredited_advance_deposit",
      ruleNumber: 6,
      severity: "high",
      title: "Settlement deducted more advance deposit than received",
      leakAmount: phantomDepositDeduction,
      contractReference: `Verified advance deposit received: $${depositPaid.toFixed(2)}`,
      settledReference: `Settlement deducted $${depositCredited.toFixed(2)} as prior deposit`,
      recommendation:
        "Confirm wire/escrow receipt with booking agent; only received deposits may be deducted from night-of walkout.",
    });
  }

  const expectedBalanceAtSettlement = Math.max(
    0,
    roundCents(expectedGrossArtistEarn - approvedWithholding - depositPaid),
  );
  const settledWalkoutPaid = nonNeg(sheet.settledWalkoutPaid);
  const payoutVariance = roundCents(settledWalkoutPaid - expectedBalanceAtSettlement);
  const walkoutShortfall = Math.max(0, roundCents(expectedBalanceAtSettlement - settledWalkoutPaid));

  // Rule 1: Residual deal formula shortfall (beyond the already itemized deduction leaks)
  const itemizedPayoutLeaksSoFar = roundCents(
    findings.reduce((sum, f) => sum + f.leakAmount, 0),
  );
  const residualFormulaLeak = Math.max(0, roundCents(walkoutShortfall - itemizedPayoutLeaksSoFar));

  if (residualFormulaLeak > 0.5) {
    findings.push({
      code: "deal_formula_shortfall",
      ruleNumber: 1,
      severity: "high",
      title: `Shortfall against contracted ${terms.formula.replace("_", " ")} formula`,
      leakAmount: residualFormulaLeak,
      contractReference: `Expected night-of balance $${expectedBalanceAtSettlement.toFixed(2)} (gross earn $${expectedGrossArtistEarn.toFixed(2)})`,
      settledReference: `Actual walkout paid $${settledWalkoutPaid.toFixed(2)}`,
      recommendation:
        "Recalculate artist backend share using the signed deal formula without double-deducting guarantee or unapproved lines.",
    });
  }

  // Rule 8: Merch split & Square CSV reconciliation
  const hasMerchSignals =
    (squareMerchLines && squareMerchLines.length > 0) ||
    nonNeg(sheet.venueMerchCutCharged) > 0 ||
    nonNeg(sheet.venueSellerFeeCharged) > 0;

  const merchReconciliation = hasMerchSignals
    ? reconcileSquareMerch(squareMerchLines ?? [], terms, sheet)
    : null;

  const merchVariance = merchReconciliation ? -merchReconciliation.totalMerchLeak : 0;

  if (merchReconciliation && merchReconciliation.totalMerchLeak > 0.5) {
    findings.push({
      code: "merch_split_or_square_variance",
      ruleNumber: 8,
      severity: merchReconciliation.totalMerchLeak >= 75 ? "high" : "medium",
      title: "Venue merch commission or Square tender discrepancy",
      leakAmount: merchReconciliation.totalMerchLeak,
      contractReference: `Agreed venue cut: ${clampPct(terms.venueSoftGoodsPct, 0)}% soft goods / ${clampPct(terms.venueRecordedMediaPct, 0)}% recorded media ($${merchReconciliation.expectedVenueMerchCut.toFixed(2)})`,
      settledReference: `Venue charged $${merchReconciliation.actualVenueMerchCut.toFixed(2)} cut${merchReconciliation.reportedMerchDiscrepancy > 0 ? ` + $${merchReconciliation.reportedMerchDiscrepancy.toFixed(2)} Square net variance` : ""}`,
      recommendation:
        "Separate recorded media (vinyl/CDs) from apparel using the Square Item Sales export and remove seller fees if band staffed table.",
    });
  }

  const totalPayoutShortfall = Math.max(walkoutShortfall, itemizedPayoutLeaksSoFar);
  const totalLeakAmount = roundCents(
    totalPayoutShortfall + (merchReconciliation?.totalMerchLeak ?? 0),
  );

  findings.sort((a, b) => b.leakAmount - a.leakAmount);

  return {
    formula: terms.formula,
    ticketTierComputedGross: tierGross,
    effectiveGrossBoxOffice,
    netBoxOfficeAfterTax,
    approvedPromoterExpenses,
    claimedPromoterExpenses,
    expenseOverage,
    expectedGrossArtistEarn,
    approvedWithholding,
    expectedBalanceAtSettlement,
    settledWalkoutPaid,
    payoutVariance,
    merchReconciliation,
    merchVariance,
    findings,
    totalLeakAmount,
    isClean: totalLeakAmount <= 0.5 && findings.length === 0,
  };
}

/**
 * Generates a calm, factual, human-reviewed reconciliation memo for the promoter/buyer.
 * Never transmitted automatically; requires explicit human review and send approval.
 */
export function buildSettlementDisputeMemo(input: {
  artistName?: string;
  venue: string;
  city?: string;
  date?: string;
  contactName?: string;
  audit: SettlementAuditResult;
}): string {
  const artist = input.artistName?.trim() || "Tour Management";
  const venue = input.venue.trim() || "Venue";
  const cityPart = input.city?.trim() ? ` (${input.city.trim()})` : "";
  const datePart = input.date?.trim() ? ` on ${input.date.trim()}` : "";
  const greeting = input.contactName?.trim() ? `Hi ${input.contactName.trim()},` : "Hi Settlement Team,";

  if (input.audit.isClean) {
    return [
      `Subject: Settlement Confirmed — ${artist} at ${venue}${datePart}`,
      "",
      greeting,
      "",
      `Thanks for a smooth show${datePart} at ${venue}${cityPart}. Our post-show reconciliation matches the signed ${input.audit.formula.replace("_", " ")} terms ($${input.audit.settledWalkoutPaid.toFixed(2)} night-of walkout). No variances flagged.`,
      "",
      `Best,`,
      artist,
    ].join("\n");
  }

  const bulletLines = input.audit.findings.map(
    (f, idx) =>
      `${idx + 1}. [Rule #${f.ruleNumber}] ${f.title} — $${f.leakAmount.toFixed(2)}\n   - Contracted: ${f.contractReference}\n   - Settled: ${f.settledReference}\n   - Requested adjustment: ${f.recommendation}`,
  );

  return [
    `Subject: Post-Show Settlement Reconciliation — ${artist} at ${venue}${datePart} ($${input.audit.totalLeakAmount.toFixed(2)} variance)`,
    "",
    greeting,
    "",
    `Thank you for hosting ${artist} at ${venue}${cityPart}${datePart}. While reconciling the final settlement sheet and Square merch totals against our signed deal memo, we flagged $${input.audit.totalLeakAmount.toFixed(2)} in variances for review:`,
    "",
    ...bulletLines,
    "",
    `Summary: Expected night-of walkout balance was $${input.audit.expectedBalanceAtSettlement.toFixed(2)} vs. $${input.audit.settledWalkoutPaid.toFixed(2)} settled${input.audit.merchReconciliation && input.audit.merchReconciliation.totalMerchLeak > 0 ? ` (plus $${input.audit.merchReconciliation.totalMerchLeak.toFixed(2)} merch commission variance)` : ""}.`,
    "",
    "Please review the lines above and let us know if we can close out the $" +
      input.audit.totalLeakAmount.toFixed(2) +
      " balance via ACH/check or share the supporting drop/expense receipts.",
    "",
    "Best regards,",
    `${artist} — Tour Settlement Desk (Human-Reviewed Draft)`,
  ].join("\n");
}
