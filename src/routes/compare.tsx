import { createFileRoute, Link } from "@tanstack/react-router";
import { Check, Minus } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";

export const Route = createFileRoute("/compare")({
  component: ComparePage,
  head: () => ({
    meta: [
      { title: "Compare · Primal Directive vs. per-seat touring tools" },
      {
        name: "description",
        content:
          "How Primal Directive's flat pass and flat monthly pricing, built-in settlement leak auditing, and 10-state corridor routing compare with typical per-seat touring software.",
      },
    ],
  }),
});

const ROWS: readonly {
  capability: string;
  primal: string;
  typical: string;
}[] = [
  {
    capability: "Pricing model",
    primal: "Flat one-time passes ($49 / $299) and flat monthly plans ($199 / $599)",
    typical: "Often per-seat / per-user subscriptions",
  },
  {
    capability: "Team scaling",
    primal: "Roster & Agency Command covers up to 10 represented acts with zero per-seat tax",
    typical: "Cost commonly grows with every added seat",
  },
  {
    capability: "Between tours",
    primal: "$19/mo Off-Season Vault keeps your workspace and history in place",
    typical: "Usually pay full rate or cancel and lose your place",
  },
  {
    capability: "Settlement auditing",
    primal: "8-rule deterministic leak auditor on guarantee, versus, split-point and merch math",
    typical: "Frequently manual, spreadsheet-based, or not included",
  },
  {
    capability: "Merch reconciliation",
    primal: "Square Item Sales CSV reconciled against the contracted venue cut",
    typical: "Often an add-on or manual spreadsheet work",
  },
  {
    capability: "Routing intelligence",
    primal:
      "10-state corridor detour-mile scoring: WV, PA, OH, KY, VA, DC, TN, NC, IN, IL",
    typical: "Usually generic mapping without detour or gap scoring",
  },
  {
    capability: "Workspace data",
    primal: "Your own PostgreSQL-backed workspace with durable per-account isolation",
    typical: "Vendor-hosted data with export limits",
  },
  {
    capability: "Outreach",
    primal: "Human-reviewed and approval-gated — messages are never auto-sent",
    typical: "Varies by product and automation settings",
  },
];

function ComparePage() {
  return (
    <main className="mx-auto max-w-5xl space-y-8 px-5 py-10">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5">
        <Link to="/" aria-label="Primal Directive home" className="inline-flex">
          <BrandLogo variant="horizontal" className="text-fg" />
        </Link>
        <nav className="flex flex-wrap items-center gap-4 text-xs font-semibold">
          <Link to="/check" className="text-muted hover:text-fg">
            Free leak check
          </Link>
          <Link to="/compare" className="text-accent">
            Compare
          </Link>
          <Link to="/pricing" className="text-muted hover:text-fg">
            Pricing
          </Link>
        </nav>
      </header>

      <div>
        <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
          Flat passes and honest settlement math.
        </h1>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted">
          Primal Directive prices work by the tour, not by the seat. Here is how that model, and
          the built-in settlement leak auditor, compare with the typical per-seat touring
          software stack.
        </p>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
        <table className="w-full min-w-[640px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-line text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
              <th scope="col" className="px-4 py-3">
                Capability
              </th>
              <th scope="col" className="px-4 py-3 text-[#EA580C]">
                Primal Directive
              </th>
              <th scope="col" className="px-4 py-3">
                Typical per-seat touring tools
              </th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row) => (
              <tr key={row.capability} className="border-b border-line/60 last:border-0 align-top">
                <th scope="row" className="px-4 py-3 text-xs font-bold text-fg">
                  {row.capability}
                </th>
                <td className="px-4 py-3 text-xs text-soft">
                  <span className="flex items-start gap-2">
                    <Check className="mt-0.5 size-3.5 shrink-0 text-[#EA580C]" />
                    <span>{row.primal}</span>
                  </span>
                </td>
                <td className="px-4 py-3 text-xs text-muted">
                  <span className="flex items-start gap-2">
                    <Minus className="mt-0.5 size-3.5 shrink-0 text-muted/70" />
                    <span>{row.typical}</span>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="text-[11px] leading-relaxed text-muted">
        This comparison describes common pricing patterns in per-seat SaaS tools generally, not
        any specific vendor. Products and terms vary; evaluate each vendor&apos;s current
        documentation. Primal Directive figures reflect the current published tiers.
      </p>

      <div className="flex flex-wrap gap-3">
        <Link
          to="/check"
          className="inline-flex min-h-11 items-center rounded-xl bg-[#EA580C] px-5 text-xs font-bold text-white hover:bg-[#D35400]"
        >
          Run the free leak check
        </Link>
        <Link
          to="/pricing"
          className="inline-flex min-h-11 items-center rounded-xl border border-line-strong bg-bg/70 px-5 text-xs font-bold text-fg hover:border-[#EA580C]/50"
        >
          See all plans
        </Link>
      </div>
    </main>
  );
}
