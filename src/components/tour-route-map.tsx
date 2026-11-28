import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Navigation, Radio } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { longDate, money } from "@/lib/format";
import {
  estimateTourDriveLeg,
  projectUsCityPoint,
  type TourDriveLeg,
} from "@/lib/tour-intelligence";
import type { Gig } from "@/lib/types";
import { cn } from "@/lib/utils";

interface MappedStop {
  gig: Gig;
  x: number;
  y: number;
  isActiveRoute: boolean;
  netYield: number;
  gross: number;
  costs: number;
}

const US_OUTLINE_PATH =
  "M 84 68 L 175 62 L 295 62 L 425 65 L 515 76 L 568 106 L 620 96 L 680 76 L 732 72 L 748 102 L 716 144 L 686 196 L 642 246 L 606 310 L 620 368 L 594 374 L 566 322 L 514 318 L 460 326 L 422 368 L 386 382 L 352 338 L 308 320 L 234 316 L 154 294 L 94 246 L 72 178 L 70 112 Z";

function arcPath(x1: number, y1: number, x2: number, y2: number): string {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  const lift = Math.min(48, Math.max(14, dist * 0.22));
  const cx = mx - (dy / (dist || 1)) * lift * 0.25;
  const cy = my - lift;
  return `M ${x1} ${y1} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x2} ${y2}`;
}

export function TourRouteMap({
  gigs,
  netByGigId,
  onSelectGig,
}: {
  gigs: readonly Gig[];
  netByGigId: ReadonlyMap<string, { gross: number; costs: number; net: number }>;
  onSelectGig: (gigId: string) => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const mapped = useMemo(() => {
    const routeStops: MappedStop[] = [];
    const leadBeacons: MappedStop[] = [];
    const sorted = [...gigs].sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"));
    for (const gig of sorted) {
      const pt = projectUsCityPoint(gig.city || gig.venue);
      if (!pt) continue;
      const econ = netByGigId.get(gig.id) ?? { gross: gig.fee || 0, costs: 0, net: gig.fee || 0 };
      const isActiveRoute = ["hold", "booked", "completed"].includes(gig.status);
      const item: MappedStop = {
        gig,
        x: pt.x,
        y: pt.y,
        isActiveRoute,
        netYield: econ.net,
        gross: econ.gross,
        costs: econ.costs,
      };
      if (isActiveRoute) routeStops.push(item);
      else if (gig.status === "lead" || gig.status === "outreach") leadBeacons.push(item);
    }
    const legs: Array<{ from: MappedStop; to: MappedStop; leg: TourDriveLeg | null }> = [];
    for (let i = 0; i < routeStops.length - 1; i += 1) {
      legs.push({
        from: routeStops[i],
        to: routeStops[i + 1],
        leg: estimateTourDriveLeg(routeStops[i].gig.city, routeStops[i + 1].gig.city),
      });
    }
    return { routeStops, leadBeacons, legs };
  }, [gigs, netByGigId]);

  const allMapped = [...mapped.routeStops, ...mapped.leadBeacons];
  const activeStop =
    allMapped.find((s) => s.gig.id === selectedId) ?? mapped.routeStops[0] ?? mapped.leadBeacons[0] ?? null;

  const chartData = useMemo(
    () =>
      mapped.routeStops.map((s) => ({
        id: s.gig.id,
        label: (s.gig.city || s.gig.venue || s.gig.name).split(",")[0].slice(0, 12),
        net: Math.round(s.netYield),
        gross: Math.round(s.gross),
        costs: Math.round(s.costs),
      })),
    [mapped.routeStops],
  );

  return (
    <div className="space-y-4">
      <section
        aria-label="Interactive US touring route map"
        className="overflow-hidden rounded-2xl border border-[#243652] bg-[#060B14] shadow-card"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1c2b42] px-4 py-3">
          <div className="flex items-center gap-2">
            <Navigation className="size-4 text-[#E25822]" />
            <div>
              <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#E25822]">
                Tour Flight-Deck Radar
              </div>
              <p className="text-xs text-muted">
                {mapped.routeStops.length} routed stop{mapped.routeStops.length === 1 ? "" : "s"} ·{" "}
                {mapped.leadBeacons.length} corridor lead beacon{mapped.leadBeacons.length === 1 ? "" : "s"}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[10px] font-semibold uppercase tracking-wider text-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-live shadow-[0_0_8px_#55d49a]" /> Booked
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-warn shadow-[0_0_8px_#ffc36e]" /> Hold
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-info shadow-[0_0_8px_#72a7ff]" /> Lead beacon
            </span>
          </div>
        </div>

        <div className="relative w-full">
          <svg
            viewBox="0 0 800 420"
            role="img"
            aria-label="US touring route map"
            className="block h-auto w-full select-none"
          >
            <defs>
              <radialGradient id="pd-map-glow" cx="55%" cy="48%" r="55%">
                <stop offset="0%" stopColor="#162844" stopOpacity="0.65" />
                <stop offset="100%" stopColor="#060B14" stopOpacity="0" />
              </radialGradient>
              <filter id="pd-node-glow" x="-50%" y="-50%" width="200%" height="200%">
                <feGaussianBlur stdDeviation="3.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            <rect width="800" height="420" fill="url(#pd-map-glow)" />

            {/* Tactical gridlines */}
            {[80, 160, 240, 320, 400, 480, 560, 640, 720].map((gx) => (
              <line key={gx} x1={gx} y1="0" x2={gx} y2="420" stroke="#18263b" strokeWidth="0.7" />
            ))}
            {[70, 140, 210, 280, 350].map((gy) => (
              <line key={gy} x1="0" y1={gy} x2="800" y2={gy} stroke="#18263b" strokeWidth="0.7" />
            ))}

            {/* Stylized US silhouette */}
            <path
              d={US_OUTLINE_PATH}
              fill="#0c1524"
              stroke="#243854"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />

            {/* Animated route arcs */}
            {mapped.legs.map(({ from, to, leg }, idx) => {
              const stroke = leg?.isFatigueLeg
                ? "#ff6b6b"
                : leg && leg.driveHours >= 4
                  ? "#ffc36e"
                  : "#55d49a";
              return (
                <g key={`${from.gig.id}-${to.gig.id}-${idx}`}>
                  <path
                    d={arcPath(from.x, from.y, to.x, to.y)}
                    fill="none"
                    stroke={stroke}
                    strokeOpacity="0.25"
                    strokeWidth="4"
                  />
                  <path
                    d={arcPath(from.x, from.y, to.x, to.y)}
                    fill="none"
                    stroke={stroke}
                    strokeWidth="2"
                    strokeDasharray="6 4"
                    filter="url(#pd-node-glow)"
                  />
                </g>
              );
            })}

            {/* Corridor lead beacons */}
            {mapped.leadBeacons.map((stop) => {
              const isSelected = activeStop?.gig.id === stop.gig.id;
              return (
                <g
                  key={stop.gig.id}
                  onClick={() => setSelectedId(stop.gig.id)}
                  className="cursor-pointer"
                >
                  <circle
                    cx={stop.x}
                    cy={stop.y}
                    r={isSelected ? 11 : 7}
                    fill="#72a7ff"
                    fillOpacity="0.22"
                  />
                  <circle
                    cx={stop.x}
                    cy={stop.y}
                    r={isSelected ? 5 : 3.5}
                    fill="#72a7ff"
                    filter="url(#pd-node-glow)"
                  />
                </g>
              );
            })}

            {/* Routed stop nodes */}
            {mapped.routeStops.map((stop, idx) => {
              const isSelected = activeStop?.gig.id === stop.gig.id;
              const color = stop.gig.status === "booked" ? "#55d49a" : "#ffc36e";
              return (
                <g
                  key={stop.gig.id}
                  onClick={() => setSelectedId(stop.gig.id)}
                  className="cursor-pointer"
                >
                  <circle
                    cx={stop.x}
                    cy={stop.y}
                    r={isSelected ? 15 : 10}
                    fill={color}
                    fillOpacity={isSelected ? "0.28" : "0.16"}
                  />
                  <circle
                    cx={stop.x}
                    cy={stop.y}
                    r={isSelected ? 6.5 : 5}
                    fill={color}
                    stroke="#060B14"
                    strokeWidth="1.5"
                    filter="url(#pd-node-glow)"
                  />
                  <text
                    x={stop.x + 10}
                    y={stop.y - 8}
                    fill="#e6edf5"
                    fontSize="10"
                    fontWeight="700"
                    fontFamily="IBM Plex Sans, sans-serif"
                  >
                    {idx + 1}. {(stop.gig.city || stop.gig.venue).split(",")[0]}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Live Telemetry HUD Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#1c2b42] bg-[#0A1424]/95 px-4 py-3 text-xs">
          {activeStop ? (
            <>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-sm font-bold text-fg">
                    {activeStop.gig.venue || activeStop.gig.name}
                  </span>
                  <span className="text-muted">
                    {activeStop.gig.city} · {longDate(activeStop.gig.date)}
                  </span>
                </div>
                <div className="mt-0.5 text-[11px] text-soft">
                  Projected net:{" "}
                  <strong
                    className={cn(
                      "tabular",
                      activeStop.netYield >= 0 ? "text-live" : "text-danger",
                    )}
                  >
                    {activeStop.netYield >= 0 ? "+" : "-"}
                    {money(Math.abs(activeStop.netYield))}
                  </strong>{" "}
                  · Gross {money(activeStop.gross)} · Costs {money(activeStop.costs)}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onSelectGig(activeStop.gig.id)}
                  className="min-h-9 rounded-lg border border-line-strong bg-surface-2 px-3 text-xs font-semibold text-fg hover:border-[#E25822]"
                >
                  Open GigDrawer
                </button>
                {activeStop.isActiveRoute ? (
                  <Link
                    to="/day-sheet"
                    search={{ gig: activeStop.gig.id }}
                    className="inline-flex min-h-9 items-center rounded-lg bg-[#E25822] px-3 text-xs font-bold text-white hover:bg-[#D35400]"
                  >
                    Day Sheet →
                  </Link>
                ) : null}
              </div>
            </>
          ) : (
            <div className="flex items-center gap-2 text-muted">
              <Radio className="size-4 text-[#E25822]" />
              <span>
                Add US cities (e.g. Nashville, Louisville, Chicago, Asheville) to your gigs to plot live route arcs and drive legs.
              </span>
            </div>
          )}
        </div>
      </section>

      {chartData.length > 0 ? (
        <section
          aria-label="Stop-by-stop net yield chart"
          className="rounded-2xl border border-[#243652] bg-[#0A1628]/90 p-4 shadow-card"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#E25822]">
                Stop-by-Stop Net Yield Horizon
              </div>
              <p className="text-xs text-muted">
                Visualizes which weekend anchors carry tight mid-week routing stops across the $0 break-even line.
              </p>
            </div>
          </div>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1d2c42" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: "#9aa5af", fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "#9aa5af", fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => `$${v}`} />
                <Tooltip
                  cursor={{ fill: "rgba(226, 88, 34, 0.08)" }}
                  contentStyle={{
                    backgroundColor: "#0A1628",
                    borderColor: "#243652",
                    borderRadius: "10px",
                    fontSize: "12px",
                  }}
                  formatter={(value: unknown) => [`$${Number(value ?? 0)}`, "Projected Net"]}
                />
                <ReferenceLine y={0} stroke="#E25822" strokeWidth={1.5} strokeDasharray="4 4" />
                <Bar dataKey="net" radius={[6, 6, 0, 0]} maxBarSize={44}>
                  {chartData.map((entry) => (
                    <Cell key={entry.id} fill={entry.net >= 0 ? "#55d49a" : "#ff6b6b"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      ) : null}
    </div>
  );
}
