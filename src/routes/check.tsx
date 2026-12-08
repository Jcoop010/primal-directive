import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { LockKeyhole } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { billingAvailability } from "@/lib/billing";
import { money } from "@/lib/format";
import {
  auditShowSettlement,
  buildSettlementDisputeMemo,
  type SquareMerchLine,
} from "@/lib/settlement-auditor";

export const Route = createFileRoute("/check")({
  component: PublicLeakCheck,
  head: () => ({
    meta: [
      { title: "Free Settlement & Merch Leak Check · Primal Directive" },
      {
        name: "description",
        content:
          "Run Primal Directive's 8-rule settlement leak auditor on one show for free. Compare expected versus settled artist net, flag variances by rule, and preview the promoter reconciliation memo.",
      },
    ],
  }),
});

const SAMPLE = {
  guarantee: "1500",
  ticketGross: "4200",
  expenses: "800",
  splitPct: "85",
  merchGross: "1400",
  venueMerchCutPct: "20",
  settled: "2200",
} as const;

function toNumber(value: string): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function merchLinesFor(merchGross: number): SquareMerchLine[] {
  if (merchGross <= 0) return [];
  return [
    {
      item: "Show merch (aggregate)",
      category: "Apparel",
      quantity: 1,
      grossSales: merchGross,
      discounts: 0,
      netSales: merchGross,
      tax: 0,
      paymentMethod: "card",
      merchBucket: "soft_goods",
    },
  ];
}

function LeakField({
  label,
  suffix,
  value,
  onChange,
}: {
  label: string;
  suffix: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block text-xs text-soft">
      <span className="mb-1 block font-semibold">
        {label} <span className="font-normal text-muted">({suffix})</span>
      </span>
      <input
        type="number"
        min={0}
        step="0.01"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="tabular w-full rounded-lg border border-line bg-bg px-3 py-2.5 text-right text-sm text-fg"
      />
    </label>
  );
}

function PublicLeakCheck() {
  const [guarantee, setGuarantee] = useState("1500");
  const [ticketGross, setTicketGross] = useState("4200");
  const [expenses, setExpenses] = useState("800");
  const [splitPct, setSplitPct] = useState("85");
  const [merchGross, setMerchGross] = useState("1400");
  const [venueMerchCutPct, setVenueMerchCutPct] = useState("20");
  const [settled, setSettled] = useState("2200");
  const [checkoutAvailable, setCheckoutAvailable] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    billingAvailability()
      .then((state) => {
        if (active) setCheckoutAvailable(state.enabled);
      })
      .catch(() => {
        if (active) setCheckoutAvailable(null);
      });
    return () => {
      active = false;
    };
  }, []);

  const audit = useMemo(() => {
    const guaranteeAmount = toNumber(guarantee);
    const gross = toNumber(ticketGross);
    const houseExpenses = toNumber(expenses);
    const split = Math.min(100, toNumber(splitPct));
    const merch = toNumber(merchGross);
    const cutPct = Math.min(100, toNumber(venueMerchCutPct));
    return auditShowSettlement({
      terms: {
        formula: "versus_net",
        guarantee: guaranteeAmount,
        artistSplitPct: split,
        houseNutCap: houseExpenses,
        venueSoftGoodsPct: cutPct,
      },
      sheet: {
        grossBoxOffice: gross,
        houseNutDeducted: houseExpenses,
        settledWalkoutPaid: toNumber(settled),
        venueMerchCutCharged: Math.round(merch * cutPct) / 100,
      },
      squareMerchLines: merchLinesFor(merch),
    });
  }, [guarantee, ticketGross, expenses, splitPct, merchGross, venueMerchCutPct, settled]);

  const memo = useMemo(
    () =>
      buildSettlementDisputeMemo({
        artistName: "Sample Artist",
        venue: "Sample Venue",
        city: "Charleston, WV",
        date: "2026-06-12",
        audit,
      }),
    [audit],
  );
  const memoPreview = memo.split("\n").slice(0, 7).join("\n");
  const shortfall = audit.payoutVariance < 0;

  function loadSample() {
    setGuarantee(SAMPLE.guarantee);
    setTicketGross(SAMPLE.ticketGross);
    setExpenses(SAMPLE.expenses);
    setSplitPct(SAMPLE.splitPct);
    setMerchGross(SAMPLE.merchGross);
    setVenueMerchCutPct(SAMPLE.venueMerchCutPct);
    setSettled(SAMPLE.settled);
  }

  return (
    <main className="mx-auto max-w-6xl space-y-7 px-5 py-10">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5">
        <div className="flex items-center gap-4">
          <Link to="/" aria-label="Primal Directive home" className="inline-flex">
            <BrandLogo variant="horizontal" className="text-fg" />
          </Link>
          <span className="hidden rounded-full border border-[#FF5A1F]/40 bg-[#FF5A1F]/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#ffb088] sm:inline">
            Free · No account
          </span>
        </div>
        <nav className="flex flex-wrap items-center gap-4 text-xs font-semibold">
          <Link to="/check" className="text-accent">
            Leak check
          </Link>
          <Link to="/compare" className="text-muted hover:text-fg">
            Compare
          </Link>
          <Link to="/pricing" className="text-muted hover:text-fg">
            Pricing
          </Link>
          <Link to="/" className="text-muted hover:text-fg">
            Open workspace →
          </Link>
        </nav>
      </header>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
            Settlement &amp; merch leak check
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            Deterministic 8-rule audit of one show. Expected versus settled artist net, exact
            dollar variances by rule, and a preview of the promoter reconciliation memo. Nothing
            leaves this page.
          </p>
        </div>
        <button
          type="button"
          onClick={loadSample}
          className="min-h-10 rounded-lg border border-[#FF5A1F]/50 bg-[#FF5A1F]/10 px-4 text-xs font-bold text-[#ffb088] hover:bg-[#FF5A1F]/20"
        >
          Load sample show
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <section aria-label="Show inputs" className="space-y-4 rounded-2xl border border-line bg-surface p-5">
          <h2 className="text-sm font-bold text-fg">Deal terms &amp; settlement sheet</h2>
          <div className="grid grid-cols-2 gap-3">
            <LeakField label="Guarantee" suffix="$" value={guarantee} onChange={setGuarantee} />
            <LeakField label="Ticket gross" suffix="$" value={ticketGross} onChange={setTicketGross} />
            <LeakField label="House nut / expenses" suffix="$" value={expenses} onChange={setExpenses} />
            <LeakField label="Artist split" suffix="%" value={splitPct} onChange={setSplitPct} />
            <LeakField label="Merch gross" suffix="$" value={merchGross} onChange={setMerchGross} />
            <LeakField
              label="Venue merch cut"
              suffix="%"
              value={venueMerchCutPct}
              onChange={setVenueMerchCutPct}
            />
            <div className="col-span-2">
              <LeakField label="Settled walkout paid" suffix="$" value={settled} onChange={setSettled} />
            </div>
          </div>
          <p className="text-[11px] leading-relaxed text-muted">
            Versus-net deal formula. Enter what the venue actually paid you as the settled walkout.
            This is an estimate for review, not a legal or accounting opinion.
          </p>
        </section>

        <section aria-label="Audit results" className="space-y-4">
          <div className="rounded-2xl border border-line bg-[#0A0C10] p-5">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
                  Expected artist net
                </div>
                <div className="tabular mt-1 text-right text-2xl font-extrabold text-fg">
                  {money(audit.expectedBalanceAtSettlement)}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
                  Settled net
                </div>
                <div className="tabular mt-1 text-right text-2xl font-extrabold text-fg">
                  {money(audit.settledWalkoutPaid)}
                </div>
              </div>
            </div>
            <div className="mt-4 flex items-center justify-between gap-3 border-t border-line/70 pt-3">
              <span className="text-xs font-semibold text-soft">
                {audit.isClean ? "Matches contract" : shortfall ? "Night-of shortfall" : "Variance"}
              </span>
              <span
                className={`tabular text-lg font-extrabold ${
                  audit.isClean ? "text-live" : "text-[#FF5A1F]"
                }`}
              >
                {audit.isClean ? money(0) : money(Math.abs(audit.payoutVariance))}
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-line bg-surface p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-bold">Flagged by rule</h2>
              <span className="tabular rounded-full border border-[#FF5A1F]/45 bg-[#FF5A1F]/12 px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#ffb088]">
                {money(audit.totalLeakAmount)} total
              </span>
            </div>
            {audit.findings.length === 0 ? (
              <p className="mt-3 text-xs text-muted">
                No leaks flagged with these numbers. Adjust an input to see a rule fire.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {audit.findings.map((finding) => (
                  <li
                    key={finding.code}
                    className="rounded-lg border border-[#FF5A1F]/35 bg-[#FF5A1F]/10 px-3 py-2"
                  >
                    <div className="flex items-center justify-between gap-3 text-xs font-bold">
                      <span className="text-fg">
                        Rule #{finding.ruleNumber} · {finding.title}
                      </span>
                      <span className="tabular shrink-0 text-[#FF5A1F]">
                        {money(finding.leakAmount)}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-muted">
                      {finding.contractReference} → {finding.settledReference}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      <section
        aria-label="Locked memo and run roll-up preview"
        className="rounded-2xl border border-line bg-surface p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-sm font-bold">
            <LockKeyhole className="size-4 text-[#FF5A1F]" /> Promoter reconciliation memo
          </h2>
          <span className="text-[10px] font-bold uppercase tracking-wider text-muted">
            Locked preview · human-reviewed draft
          </span>
        </div>
        <div className="relative mt-3 overflow-hidden rounded-xl border border-line bg-bg/70">
          <pre className="whitespace-pre-wrap p-4 font-sans text-xs leading-relaxed text-soft">
            {memoPreview}
          </pre>
          <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-bg to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-4 text-center">
            <p className="text-[11px] font-semibold text-muted">
              Full memo, band split receipt, and multi-show run roll-up unlock with a pass.
            </p>
            {checkoutAvailable === false ? (
              <p className="mt-2 text-[11px] font-bold text-[#FF5A1F]">
                Checkout opens soon · the free check stays open.
              </p>
            ) : (
              <div className="mt-2 flex flex-wrap justify-center gap-2">
                <Link
                  to="/pricing"
                  className="inline-flex min-h-9 items-center rounded-lg bg-[#FF5A1F] px-3 text-[11px] font-bold text-white hover:bg-[#D35400]"
                >
                  $49 Weekend Pass
                </Link>
                <Link
                  to="/pricing"
                  className="inline-flex min-h-9 items-center rounded-lg border border-[#FF5A1F]/50 px-3 text-[11px] font-bold text-[#ffb088] hover:bg-[#FF5A1F]/10"
                >
                  $299 Full Tour Pass
                </Link>
              </div>
            )}
          </div>
        </div>
        <div className="mt-4 grid gap-2 rounded-xl border border-line bg-bg/70 p-4 text-xs">
          <div className="flex items-center justify-between font-semibold text-soft">
            <span>Multi-show run roll-up</span>
            <LockKeyhole className="size-3.5 text-muted" />
          </div>
          <div aria-hidden="true" className="select-none space-y-1.5 blur-[3px]">
            <div className="flex justify-between tabular text-muted">
              <span>3-show run · total leak</span>
              <span>{money(audit.totalLeakAmount * 3)}</span>
            </div>
            <div className="flex justify-between tabular text-muted">
              <span>Avg variance / night</span>
              <span>{money(audit.payoutVariance)}</span>
            </div>
            <div className="flex justify-between tabular text-muted">
              <span>Run break-even status</span>
              <span>tight</span>
            </div>
          </div>
        </div>
      </section>

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5 text-xs text-muted">
        <span>Primal Directive · Deadhead Cut / Corridor Lock</span>
        <div className="flex gap-4">
          <Link to="/compare" className="text-accent">
            Compare pricing models
          </Link>
          <Link to="/pricing" className="text-accent">
            Plans
          </Link>
        </div>
      </footer>
    </main>
  );
}
