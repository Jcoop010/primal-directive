import { useMemo } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AlertTriangle, ArrowUpRight, Download, MapPin, Navigation, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { TourRouteMap } from "@/components/tour-route-map";
import { computePreShowYield } from "@/lib/agent-signal-scoring";
import { buildTourIcsCalendar, estimateTourDriveLeg } from "@/lib/tour-intelligence";
import { money, longDate } from "@/lib/format";
import { summarizeTour } from "@/lib/tour-economics";
import { summarizeMerch } from "@/lib/merch-ops";
import { useMusician } from "@/lib/store";

export const Route = createFileRoute("/tour")({ component: TourPage });

function Metric({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <Card className="p-4">
      <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">{label}</div>
      <div className="mt-2 text-2xl font-extrabold tracking-tight tabular">{value}</div>
      <div className="mt-1 text-xs text-muted">{detail}</div>
    </Card>
  );
}

function TourPage() {
  const gigs = useMusician((s) => s.gigs);
  const profile = useMusician((s) => s.profile);
  const openGig = useMusician((s) => s.openGig);
  const entries = useMusician((s) => s.money);
  const merchSales = useMusician((s) => s.merchSales);
  const merchProducts = useMusician((s) => s.merchProducts);
  const merchOrders = useMusician((s) => s.merchOrders);
  const merchRefunds = useMusician((s) => s.merchRefunds);

  const stopYieldById = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computePreShowYield>>();
    for (const gig of gigs) {
      const recordedCosts = entries
        .filter((entry) => entry.gigId === gig.id && entry.type === "cost")
        .reduce((sum, entry) => sum + (Number.isFinite(entry.amount) ? entry.amount : 0), 0);
      const payout =
        typeof gig.guaranteeOrSplitEst === "number" && Number.isFinite(gig.guaranteeOrSplitEst)
          ? gig.guaranteeOrSplitEst
          : Math.max(0, Number.isFinite(gig.fee) ? gig.fee : 0);
      const roadRoom =
        typeof gig.roadAndRoomCostEst === "number" && Number.isFinite(gig.roadAndRoomCostEst)
          ? gig.roadAndRoomCostEst
          : 0;
      map.set(
        gig.id,
        computePreShowYield({
          guaranteeOrSplitEst: payout,
          estAttendance: gig.estAttendance ?? 0,
          merchPerHeadEst: gig.merchPerHeadEst ?? 0,
          roadAndRoomCostEst: roadRoom + Math.max(0, recordedCosts),
        }),
      );
    }
    return map;
  }, [gigs, entries]);

  const tour = useMemo(() => {
    const stops = gigs
      .filter((gig) => ["hold", "booked", "completed"].includes(gig.status))
      .map((gig) => {
        const costs = entries
          .filter((entry) => entry.gigId === gig.id && entry.type === "cost")
          .reduce((sum, entry) => sum + (Number.isFinite(entry.amount) ? entry.amount : 0), 0);
        const netRecordedCosts = Math.max(0, costs);
        const yieldEst = stopYieldById.get(gig.id);
        const expectedGuarantee = yieldEst?.payoutEst ?? Math.max(0, Number.isFinite(gig.fee) ? gig.fee : 0);
        const expectedMerch = yieldEst?.merchGrossEst ?? 0;
        const roadAndRoom =
          typeof gig.roadAndRoomCostEst === "number" && Number.isFinite(gig.roadAndRoomCostEst)
            ? Math.max(0, gig.roadAndRoomCostEst)
            : 0;
        return {
          id: gig.id,
          label: [gig.venue || gig.name, gig.city].filter(Boolean).join(" · "),
          date: gig.date,
          expectedGuarantee,
          expectedDoor: 0,
          expectedMerch,
          travelCost: roadAndRoom,
          lodgingCost: 0,
          crewCost: 0,
          productionCost: 0,
          otherCosts: netRecordedCosts,
          confidence: Math.min(1, Math.max(0, Number.isFinite(gig.conf) ? gig.conf : 0)),
        };
      });
    return summarizeTour(stops);
  }, [gigs, entries, stopYieldById]);

  const actualMerch = useMemo(
    () => summarizeMerch(merchProducts, merchSales, merchOrders, merchRefunds),
    [merchProducts, merchSales, merchOrders, merchRefunds],
  );
  const actualMerchRevenue = actualMerch.netSales;
  const actualMerchProfit = actualMerch.grossProfit;
  const actualMerchUnits = actualMerch.unitsSold;
  const merchByGig = new Map<string, { revenue: number; grossProfit: number; units: number }>();
  for (const gig of gigs) {
    const summary = summarizeMerch(
      merchProducts,
      merchSales.filter((sale) => sale.gigId === gig.id),
      merchOrders,
      merchRefunds,
    );
    if (summary.unitsSold || summary.netSales || summary.grossProfit) {
      merchByGig.set(gig.id, {
        revenue: summary.netSales,
        grossProfit: summary.grossProfit,
        units: summary.unitsSold,
      });
    }
  }

  const stopsByDate = [...tour.stops].sort((a, b) => {
    const aDate = gigs.find((gig) => gig.id === a.id)?.date ?? "";
    const bDate = gigs.find((gig) => gig.id === b.id)?.date ?? "";
    return aDate.localeCompare(bDate);
  });

  const driveLegs = useMemo(() => {
    const legs = new Map<string, ReturnType<typeof estimateTourDriveLeg>>();
    let totalMiles = 0;
    let totalFuel = 0;
    let fatigueCount = 0;
    for (let i = 0; i < stopsByDate.length - 1; i += 1) {
      const curr = gigs.find((g) => g.id === stopsByDate[i].id);
      const next = gigs.find((g) => g.id === stopsByDate[i + 1].id);
      const leg = estimateTourDriveLeg(curr?.city, next?.city);
      if (leg) {
        legs.set(stopsByDate[i].id, leg);
        totalMiles += leg.miles;
        totalFuel += leg.estFuelCost;
        if (leg.isFatigueLeg) fatigueCount += 1;
      }
    }
    return { legs, totalMiles, totalFuel, fatigueCount };
  }, [stopsByDate, gigs]);

  function downloadTourIcs() {
    const ics = buildTourIcsCalendar(gigs, profile.artistName);
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "primal-directive-tour.ics";
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Exported tour calendar (.ics)");
  }

  const netByGigId = useMemo(() => {
    const map = new Map<string, { gross: number; costs: number; net: number }>();
    for (const [id, est] of stopYieldById.entries()) {
      map.set(id, {
        gross: est.totalGrossEst,
        costs: est.roadAndRoomCostEst,
        net: est.netYieldEst,
      });
    }
    return map;
  }, [stopYieldById]);

  return (
    <div className="space-y-4">
      <TourRouteMap gigs={gigs} netByGigId={netByGigId} onSelectGig={(id) => openGig(id)} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Metric label="Projected gross" value={money(tour.expectedGross)} detail="Payout/guarantee + pre-show merch est." />
        <Metric label="Road & linked costs" value={money(tour.expectedCosts)} detail="Pre-show road/room + logged expenses" />
        <Metric label="Projected net yield" value={money(tour.expectedNet)} detail="Across holds, booked & completed stops" />
        <Metric label="Confidence-weighted net" value={money(tour.riskAdjustedNet)} detail="Weighted by gig confidence %" />
        <Metric label="Actual merch sales" value={money(actualMerchRevenue)} detail={`${actualMerchUnits} units recorded`} />
        <Metric label="Merch gross profit" value={money(actualMerchProfit)} detail="Recorded sales less saved item costs" />
      </div>

      <Card className="p-4">
        <div className="flex items-start gap-3">
          <Wallet className="mt-0.5 size-4 shrink-0 text-accent" />
          <div>
            <div className="text-sm font-semibold">Live tour economics</div>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Combines each stop&apos;s pre-show net yield estimate (guarantee/split, attendance × merch/head, and road/room costs) with logged show expenses. Click any stop below to tune numbers in the Gig Drawer.
            </p>
          </div>
        </div>
      </Card>

      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold">Tour stops &amp; drive legs</h3>
            {driveLegs.totalMiles > 0 ? (
              <p className="mt-0.5 text-xs text-muted">
                Est. road total: <span className="tabular font-semibold text-fg">~{driveLegs.totalMiles.toLocaleString()} mi</span> ·{" "}
                <span className="tabular font-semibold text-fg">~${driveLegs.totalFuel} fuel</span>
                {driveLegs.fatigueCount > 0 ? (
                  <span className="ml-1.5 font-semibold text-warn">
                    · {driveLegs.fatigueCount} long leg{driveLegs.fatigueCount > 1 ? "s" : ""} (&ge;6h)
                  </span>
                ) : null}
              </p>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">{tour.stopCount} stops</span>
            <button
              type="button"
              onClick={downloadTourIcs}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3 text-xs font-semibold text-fg hover:border-[#E25822]"
            >
              <Download className="size-3.5 text-[#E25822]" /> Export .ics
            </button>
          </div>
        </div>

        {stopsByDate.length === 0 ? (
          <Card className="p-5">
            <div className="text-sm font-semibold">Your tour plan starts here.</div>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              Add shows to your pipeline, then move serious opportunities to Hold or Booked. This page will compare their expected economics automatically.
            </p>
            <Link to="/gigs" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-accent hover:opacity-80">
              Open gig pipeline <ArrowUpRight className="size-4" />
            </Link>
          </Card>
        ) : (
          <div className="space-y-2">
            {stopsByDate.map((stop) => {
              const gig = gigs.find((item) => item.id === stop.id);
              const status = gig?.status ?? "lead";
              const merch = merchByGig.get(stop.id);
              const yieldEst = stopYieldById.get(stop.id);
              const driveLeg = driveLegs.legs.get(stop.id);
              return (
                <div key={stop.id} className="space-y-2">
                <button
                  type="button"
                  onClick={() => openGig(stop.id)}
                  className="block w-full text-left"
                >
                <Card className="p-4 transition-colors hover:border-accent/50">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold">{gig?.name || stop.label}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                        <MapPin className="size-3.5 shrink-0" />
                        <span className="truncate">{[gig?.venue, gig?.city].filter(Boolean).join(" · ") || "Venue details needed"}</span>
                        {gig?.corridor ? <span className="text-info">· {gig.corridor}</span> : null}
                      </div>
                      <div className="mt-1 text-xs text-muted">{longDate(gig?.date)} · {status}</div>
                      {merch && <div className="mt-1 text-xs font-medium text-accent">Actual merch: {money(merch.revenue)} sales · {merch.units} units · {money(merch.grossProfit)} gross profit</div>}
                    </div>
                    <div className="shrink-0 text-right">
                      <div className={`text-sm font-bold tabular ${stop.expectedNet < 0 ? "text-danger" : "text-live"}`}>{money(stop.expectedNet)}</div>
                      <div className="mt-1 text-[10px] text-muted">projected net</div>
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-4 gap-2 border-t border-line pt-3">
                    <div>
                      <div className="text-[9px] font-bold uppercase tracking-[0.1em] text-muted">Gross</div>
                      <div className="mt-1 text-xs font-semibold tabular">{money(stop.expectedGross)}</div>
                    </div>
                    <div>
                      <div className="text-[9px] font-bold uppercase tracking-[0.1em] text-muted">Costs</div>
                      <div className="mt-1 text-xs font-semibold tabular">{money(stop.expectedCosts)}</div>
                    </div>
                    <div>
                      <div className="text-[9px] font-bold uppercase tracking-[0.1em] text-muted">BE heads</div>
                      <div className="mt-1 text-xs font-semibold tabular">
                        {yieldEst?.breakEvenAttendance === null || yieldEst?.breakEvenAttendance === undefined
                          ? "—"
                          : yieldEst.breakEvenAttendance}
                      </div>
                    </div>
                    <div>
                      <div className="text-[9px] font-bold uppercase tracking-[0.1em] text-muted">Confidence</div>
                      <div className="mt-1 text-xs font-semibold tabular">{Math.round(stop.confidence * 100)}%</div>
                    </div>
                  </div>
                </Card>
                </button>
                {driveLeg ? (
                  <div className="mx-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line/70 bg-bg/60 px-3 py-1.5 text-[11px] text-muted">
                    <span className="inline-flex items-center gap-1.5">
                      <Navigation className="size-3 text-[#E25822]" />
                      <span className="font-semibold text-soft">
                        {driveLeg.fromCity} → {driveLeg.toCity}
                      </span>
                      <span className="tabular">
                        · ~{driveLeg.miles} mi · {driveLeg.driveLabel} · ~${driveLeg.estFuelCost} fuel
                      </span>
                    </span>
                    {driveLeg.isFatigueLeg ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-warn/50 bg-warn/15 px-2 py-0.5 text-[10px] font-bold text-warn">
                        <AlertTriangle className="size-3" /> Long drive (&ge;6h)
                      </span>
                    ) : null}
                  </div>
                ) : null}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
