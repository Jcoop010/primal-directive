import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  auditShowSettlement,
  buildSettlementDisputeMemo,
  parseSquareMerchCsv,
  SETTLEMENT_DEAL_FORMULAS,
  type SettlementDealFormula,
} from "@/lib/settlement-auditor";
import { saveShowSettlementAudit } from "@/lib/settlement-audits";
import type { DealType } from "@/lib/types";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";

export function SettlementLeakAuditorPanel(props: {
  gigId?: string;
  artistName?: string;
  venue: string;
  city: string;
  date: string;
  contactName?: string;
  dealType?: DealType | "";
  guaranteeEst: number;
  actualPayout: number;
  actualMerchGross: number;
}) {
  const defaultFormula: SettlementDealFormula =
    props.dealType === "door_split"
      ? "door_split"
      : props.dealType === "versus"
        ? "versus_net"
        : "guarantee";

  const [formula, setFormula] = useState<SettlementDealFormula>(defaultFormula);
  const [guarantee, setGuarantee] = useState(
    props.guaranteeEst > 0 ? String(props.guaranteeEst) : "1000",
  );
  const [artistSplitPct, setArtistSplitPct] = useState("85");
  const [houseNutCap, setHouseNutCap] = useState("600");
  const [soundLightsCap, setSoundLightsCap] = useState("250");
  const [advanceDepositPaid, setAdvanceDepositPaid] = useState("0");
  const [venueSoftGoodsPct, setVenueSoftGoodsPct] = useState("15");
  const [venueRecordedMediaPct, setVenueRecordedMediaPct] = useState("0");
  const [venueProvidesSeller, setVenueProvidesSeller] = useState(false);

  const [grossBoxOffice, setGrossBoxOffice] = useState("");
  const [salesTaxDeducted, setSalesTaxDeducted] = useState("0");
  const [facilityFeesDeducted, setFacilityFeesDeducted] = useState("0");
  const [ccFeesDeducted, setCcFeesDeducted] = useState("0");
  const [proRoyaltyDeducted, setProRoyaltyDeducted] = useState("0");
  const [houseNutDeducted, setHouseNutDeducted] = useState("0");
  const [soundLightsDeducted, setSoundLightsDeducted] = useState("0");
  const [withholdingDeducted, setWithholdingDeducted] = useState("0");
  const [depositCreditedOnSheet, setDepositCreditedOnSheet] = useState("0");
  const [settledWalkoutPaid, setSettledWalkoutPaid] = useState(
    props.actualPayout > 0 ? String(props.actualPayout) : "",
  );
  const [venueMerchCutCharged, setVenueMerchCutCharged] = useState("0");
  const [venueSellerFeeCharged, setVenueSellerFeeCharged] = useState("0");
  const [squareCsvText, setSquareCsvText] = useState("");
  const [saving, setSaving] = useState(false);
  const [memoCopied, setMemoCopied] = useState(false);

  const squareLines = useMemo(() => parseSquareMerchCsv(squareCsvText), [squareCsvText]);

  const hasInputs =
    grossBoxOffice.trim() !== "" ||
    settledWalkoutPaid.trim() !== "" ||
    squareLines.length > 0 ||
    Number(venueMerchCutCharged) > 0;

  const terms = useMemo(
    () => ({
      formula,
      guarantee: Math.max(0, Number(guarantee) || 0),
      artistSplitPct: Math.min(100, Math.max(0, Number(artistSplitPct) || 85)),
      houseNutCap: houseNutCap.trim() === "" ? undefined : Math.max(0, Number(houseNutCap) || 0),
      soundLightsCap:
        soundLightsCap.trim() === "" ? undefined : Math.max(0, Number(soundLightsCap) || 0),
      allowFacilityFeeDeduction: false,
      maxCcFeePct: 3.5,
      maxProRoyaltyPct: 3.0,
      advanceDepositPaid: Math.max(0, Number(advanceDepositPaid) || 0),
      contractedWithholdingPct: 0,
      venueSoftGoodsPct: Math.max(0, Number(venueSoftGoodsPct) || 0),
      venueRecordedMediaPct: Math.max(0, Number(venueRecordedMediaPct) || 0),
      venueProvidesSeller,
    }),
    [
      formula,
      guarantee,
      artistSplitPct,
      houseNutCap,
      soundLightsCap,
      advanceDepositPaid,
      venueSoftGoodsPct,
      venueRecordedMediaPct,
      venueProvidesSeller,
    ],
  );

  const sheet = useMemo(
    () => ({
      grossBoxOffice: Math.max(0, Number(grossBoxOffice) || 0),
      salesTaxDeducted: Math.max(0, Number(salesTaxDeducted) || 0),
      facilityFeesDeducted: Math.max(0, Number(facilityFeesDeducted) || 0),
      ccFeesDeducted: Math.max(0, Number(ccFeesDeducted) || 0),
      proRoyaltyDeducted: Math.max(0, Number(proRoyaltyDeducted) || 0),
      houseNutDeducted: Math.max(0, Number(houseNutDeducted) || 0),
      soundLightsDeducted: Math.max(0, Number(soundLightsDeducted) || 0),
      withholdingDeducted: Math.max(0, Number(withholdingDeducted) || 0),
      withholdingVoucherProvided: false,
      depositCreditedOnSheet: Math.max(0, Number(depositCreditedOnSheet) || 0),
      settledWalkoutPaid:
        settledWalkoutPaid.trim() !== ""
          ? Math.max(0, Number(settledWalkoutPaid) || 0)
          : Math.max(0, props.actualPayout || 0),
      venueMerchCutCharged: Math.max(0, Number(venueMerchCutCharged) || 0),
      venueSellerFeeCharged: Math.max(0, Number(venueSellerFeeCharged) || 0),
    }),
    [
      grossBoxOffice,
      salesTaxDeducted,
      facilityFeesDeducted,
      ccFeesDeducted,
      proRoyaltyDeducted,
      houseNutDeducted,
      soundLightsDeducted,
      withholdingDeducted,
      depositCreditedOnSheet,
      settledWalkoutPaid,
      props.actualPayout,
      venueMerchCutCharged,
      venueSellerFeeCharged,
    ],
  );

  const audit = useMemo(
    () => auditShowSettlement({ terms, sheet, squareMerchLines: squareLines }),
    [terms, sheet, squareLines],
  );

  function copyDisputeMemo() {
    const memo = buildSettlementDisputeMemo({
      artistName: props.artistName,
      venue: props.venue || "Venue",
      city: props.city,
      date: props.date,
      contactName: props.contactName,
      audit,
    });
    void navigator.clipboard
      ?.writeText(memo)
      .then(() => {
        setMemoCopied(true);
        toast.success("Human-reviewed reconciliation memo copied");
        window.setTimeout(() => setMemoCopied(false), 2000);
      })
      .catch(() => toast.error("Could not copy memo"));
  }

  async function persistAudit() {
    if (!props.gigId) {
      toast.error("Save this gig first before archiving a settlement audit");
      return;
    }
    setSaving(true);
    try {
      await saveShowSettlementAudit({
        data: {
          gigId: props.gigId,
          venue: props.venue || "Venue",
          city: props.city || undefined,
          showDate: props.date || undefined,
          terms,
          sheet,
          squareCsvText: squareCsvText.trim() || undefined,
        },
      });
      toast.success("Settlement audit saved to your private ledger");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save settlement audit");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-3 rounded-xl border border-[#1B365D] bg-[#0B1524]/90 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-[#ffb088]">
            8-Rule Settlement &amp; Square Merch Leak Auditor
          </h4>
          <p className="text-[11px] text-muted">
            Deterministic contract vs. promoter sheet &amp; Square item-sales reconciliation.
          </p>
        </div>
        {hasInputs ? (
          audit.isClean ? (
            <span className="rounded-full border border-live/50 bg-live/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-live">
              0 Leaks · Verified
            </span>
          ) : (
            <span className="tabular rounded-full border border-danger/60 bg-danger/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-danger">
              ${audit.totalLeakAmount.toFixed(2)} Variance Flagged
            </span>
          )
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        <label className="space-y-1 text-[11px] text-soft">
          <span>Deal formula</span>
          <NativeSelect
            value={formula}
            onChange={(e) => setFormula(e.target.value as SettlementDealFormula)}
          >
            {SETTLEMENT_DEAL_FORMULAS.map((f) => (
              <option key={f} value={f}>
                {f.replace("_", " ")}
              </option>
            ))}
          </NativeSelect>
        </label>
        <label className="space-y-1 text-[11px] text-soft">
          <span>Guarantee ($)</span>
          <Input
            type="number"
            step="any"
            min={0}
            value={guarantee}
            onChange={(e) => setGuarantee(e.target.value)}
          />
        </label>
        <label className="space-y-1 text-[11px] text-soft">
          <span>Artist split (%)</span>
          <Input
            type="number"
            step="any"
            min={0}
            max={100}
            value={artistSplitPct}
            onChange={(e) => setArtistSplitPct(e.target.value)}
          />
        </label>
        <label className="space-y-1 text-[11px] text-soft">
          <span>House nut cap ($)</span>
          <Input
            type="number"
            step="any"
            min={0}
            value={houseNutCap}
            onChange={(e) => setHouseNutCap(e.target.value)}
          />
        </label>
        <label className="space-y-1 text-[11px] text-soft">
          <span>Sound/lights cap ($)</span>
          <Input
            type="number"
            step="any"
            min={0}
            value={soundLightsCap}
            onChange={(e) => setSoundLightsCap(e.target.value)}
          />
        </label>
        <label className="space-y-1 text-[11px] text-soft">
          <span>Deposit received ($)</span>
          <Input
            type="number"
            step="any"
            min={0}
            value={advanceDepositPaid}
            onChange={(e) => setAdvanceDepositPaid(e.target.value)}
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2.5 border-t border-[#1B365D] pt-2.5 sm:grid-cols-3">
        <label className="space-y-1 text-[11px] text-soft">
          <span>Sheet gross box ($)</span>
          <Input
            type="number"
            step="any"
            min={0}
            placeholder="4200"
            value={grossBoxOffice}
            onChange={(e) => setGrossBoxOffice(e.target.value)}
          />
        </label>
        <label className="space-y-1 text-[11px] text-soft">
          <span>Sales tax ($)</span>
          <Input
            type="number"
            step="any"
            min={0}
            value={salesTaxDeducted}
            onChange={(e) => setSalesTaxDeducted(e.target.value)}
          />
        </label>
        <label className="space-y-1 text-[11px] text-soft">
          <span>Walkout paid ($)</span>
          <Input
            type="number"
            step="any"
            min={0}
            placeholder="1400"
            value={settledWalkoutPaid}
            onChange={(e) => setSettledWalkoutPaid(e.target.value)}
          />
        </label>
        <label className="space-y-1 text-[11px] text-soft">
          <span>House nut charged ($)</span>
          <Input
            type="number"
            step="any"
            min={0}
            value={houseNutDeducted}
            onChange={(e) => setHouseNutDeducted(e.target.value)}
          />
        </label>
        <label className="space-y-1 text-[11px] text-soft">
          <span>Sound/lights charged ($)</span>
          <Input
            type="number"
            step="any"
            min={0}
            value={soundLightsDeducted}
            onChange={(e) => setSoundLightsDeducted(e.target.value)}
          />
        </label>
        <label className="space-y-1 text-[11px] text-soft">
          <span>Facility + CC fees ($)</span>
          <Input
            type="number"
            step="any"
            min={0}
            value={facilityFeesDeducted}
            onChange={(e) => {
              setFacilityFeesDeducted(e.target.value);
              setCcFeesDeducted("0");
            }}
          />
        </label>
        <label className="space-y-1 text-[11px] text-soft">
          <span>PRO / ASCAP-BMI ($)</span>
          <Input
            type="number"
            step="any"
            min={0}
            value={proRoyaltyDeducted}
            onChange={(e) => setProRoyaltyDeducted(e.target.value)}
          />
        </label>
        <label className="space-y-1 text-[11px] text-soft">
          <span>Withholding ($)</span>
          <Input
            type="number"
            step="any"
            min={0}
            value={withholdingDeducted}
            onChange={(e) => setWithholdingDeducted(e.target.value)}
          />
        </label>
        <label className="space-y-1 text-[11px] text-soft">
          <span>Deposit deducted ($)</span>
          <Input
            type="number"
            step="any"
            min={0}
            value={depositCreditedOnSheet}
            onChange={(e) => setDepositCreditedOnSheet(e.target.value)}
          />
        </label>
      </div>

      <div className="space-y-2 border-t border-[#1B365D] pt-2.5">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <label className="space-y-1 text-[11px] text-soft">
            <span>Soft-goods cut (%)</span>
            <Input
              type="number"
              step="any"
              min={0}
              max={50}
              value={venueSoftGoodsPct}
              onChange={(e) => setVenueSoftGoodsPct(e.target.value)}
            />
          </label>
          <label className="space-y-1 text-[11px] text-soft">
            <span>Vinyl/CD cut (%)</span>
            <Input
              type="number"
              step="any"
              min={0}
              max={50}
              value={venueRecordedMediaPct}
              onChange={(e) => setVenueRecordedMediaPct(e.target.value)}
            />
          </label>
          <label className="space-y-1 text-[11px] text-soft">
            <span>Venue cut taken ($)</span>
            <Input
              type="number"
              step="any"
              min={0}
              value={venueMerchCutCharged}
              onChange={(e) => setVenueMerchCutCharged(e.target.value)}
            />
          </label>
          <label className="space-y-1 text-[11px] text-soft">
            <span>Seller fee taken ($)</span>
            <Input
              type="number"
              step="any"
              min={0}
              value={venueSellerFeeCharged}
              onChange={(e) => setVenueSellerFeeCharged(e.target.value)}
            />
          </label>
        </div>
        <label className="inline-flex items-center gap-2 text-[11px] text-soft">
          <input
            type="checkbox"
            checked={venueProvidesSeller}
            onChange={(e) => setVenueProvidesSeller(e.target.checked)}
            className="size-3.5 accent-[#FF5A1F]"
          />
          <span>Venue provided dedicated merch seller</span>
        </label>
        <label className="block space-y-1 text-[11px] text-soft">
          <span>
            Square Item Sales CSV paste (reconciles apparel vs. vinyl/CD splits automatically)
          </span>
          <Textarea
            rows={3}
            value={squareCsvText}
            onChange={(e) => setSquareCsvText(e.target.value)}
            placeholder={'Item,Category,Qty,Gross Sales,Discounts,Net Sales,Tax,Payment Method\n"Tour Tee",Apparel,18,$630.00,$0.00,$630.00,$37.80,Card'}
          />
        </label>
        {audit.merchReconciliation && squareLines.length > 0 ? (
          <div className="rounded-lg border border-line bg-bg/70 px-3 py-2 text-[11px] text-soft">
            Square parsed: <strong className="tabular text-fg">{audit.merchReconciliation.totalUnits}</strong> units · Soft goods{" "}
            <strong className="tabular text-fg">${audit.merchReconciliation.softGoodsNetSales.toFixed(2)}</strong> · Vinyl/CD{" "}
            <strong className="tabular text-fg">${audit.merchReconciliation.recordedMediaNetSales.toFixed(2)}</strong> · Expected venue cut{" "}
            <strong className="tabular text-live">${audit.merchReconciliation.expectedVenueMerchCut.toFixed(2)}</strong>
          </div>
        ) : null}
      </div>

      {hasInputs ? (
        <div className="space-y-2 rounded-lg border border-line bg-bg/80 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-soft">
              Expected walkout:{" "}
              <strong className="tabular text-fg">
                ${audit.expectedBalanceAtSettlement.toFixed(2)}
              </strong>{" "}
              vs. Settled:{" "}
              <strong className="tabular text-fg">${audit.settledWalkoutPaid.toFixed(2)}</strong>
            </span>
            <span
              className={`tabular font-bold ${
                audit.isClean ? "text-live" : "text-danger"
              }`}
            >
              {audit.isClean
                ? "Matches Contract"
                : `Total Leak: $${audit.totalLeakAmount.toFixed(2)}`}
            </span>
          </div>
          {audit.findings.length > 0 ? (
            <ul className="space-y-1.5 text-[11px]">
              {audit.findings.map((f) => (
                <li
                  key={f.code}
                  className="rounded border border-danger/35 bg-danger/10 px-2.5 py-1.5 text-fg"
                >
                  <div className="flex items-center justify-between gap-2 font-semibold">
                    <span>
                      Rule #{f.ruleNumber}: {f.title}
                    </span>
                    <span className="tabular text-danger">${f.leakAmount.toFixed(2)}</span>
                  </div>
                  <div className="mt-0.5 text-muted">
                    {f.contractReference} → {f.settledReference}
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-[10px] text-muted">
              Human-reviewed only — never auto-emailed to promoter.
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={copyDisputeMemo}
                className="min-h-9 rounded-lg border border-line-strong bg-surface-2 px-3 text-xs font-semibold text-fg hover:border-[#FF5A1F]"
              >
                {memoCopied ? "Copied Memo!" : "Copy Reconciliation Memo"}
              </button>
              {props.gigId ? (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void persistAudit()}
                  className="min-h-9 rounded-lg bg-[#FF5A1F] px-3 text-xs font-bold text-white hover:bg-[#D35400] disabled:opacity-50"
                >
                  {saving ? "Saving…" : "Save Audit"}
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
