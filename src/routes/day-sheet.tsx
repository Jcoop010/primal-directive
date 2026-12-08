import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  Check,
  ClipboardCopy,
  Clock,
  Eye,
  FileText,
  Mail,
  MapPin,
  MessageSquare,
  Navigation,
  Phone,
  Printer,
  ShieldCheck,
  Wifi,
} from "lucide-react";
import { toast } from "sonner";
import { BrandLogo } from "@/components/brand-logo";
import { Card } from "@/components/ui/card";
import {
  buildBandCallSheetText,
  buildVenueAdvanceEmail,
  computePreShowYield,
} from "@/lib/agent-signal-scoring";
import { computeShowDayHudState } from "@/lib/tour-intelligence";
import { longDate, money } from "@/lib/format";
import { useMusician } from "@/lib/store";
import { BOOKING_STAGE_LABEL, GIG_STATUS_LABEL } from "@/lib/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/day-sheet")({
  validateSearch: (search: Record<string, unknown>): { gig?: string } =>
    typeof search.gig === "string" && search.gig.trim() ? { gig: search.gig.trim() } : {},
  component: RoadDaySheetPage,
});

function RoadDaySheetPage() {
  const { gig: gigId } = Route.useSearch();
  const gigs = useMusician((s) => s.gigs);
  const profile = useMusician((s) => s.profile);
  const openGig = useMusician((s) => s.openGig);
  const [copiedKind, setCopiedKind] = useState<"call" | "advance" | null>(null);
  const [redMode, setRedMode] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const gig = gigId ? gigs.find((item) => item.id === gigId) : undefined;
  const upcomingShows = gigs
    .filter((item) => item.status === "booked" || item.status === "hold")
    .sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"));

  function copyText(kind: "call" | "advance", text: string, label: string) {
    void navigator.clipboard
      ?.writeText(text)
      .then(() => {
        setCopiedKind(kind);
        toast.success(`${label} copied`);
        window.setTimeout(() => setCopiedKind(null), 2000);
      })
      .catch(() => toast.error(`Could not copy ${label.toLowerCase()}`));
  }

  if (!gig) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            to="/gigs"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3.5 text-xs font-semibold text-fg hover:border-accent"
          >
            <ArrowLeft className="size-3.5" /> Back to Gigs
          </Link>
        </div>
        <Card className="p-6">
          <h2 className="font-display text-xl font-bold text-fg">Select a show for its Road Day Sheet</h2>
          <p className="mt-1 text-xs text-muted">
            Choose a booked or hold date below to view its print-ready run-of-show, venue logistics, and band call sheet.
          </p>
          {upcomingShows.length === 0 ? (
            <p className="mt-4 text-xs text-muted">
              No booked or hold shows saved yet. Open a gig from{" "}
              <Link to="/gigs" className="font-semibold text-accent underline">
                /gigs
              </Link>{" "}
              and fill out Section 5 (Show advance).
            </p>
          ) : (
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {upcomingShows.map((item) => (
                <Link
                  key={item.id}
                  to="/day-sheet"
                  search={{ gig: item.id }}
                  className="flex items-center justify-between gap-3 rounded-xl border border-line bg-bg/70 px-4 py-3 text-left transition-colors hover:border-[#FF5A1F]"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-fg">
                      {item.venue || item.name}
                    </div>
                    <div className="mt-0.5 truncate text-xs text-muted">
                      {item.city || "City TBD"} · {longDate(item.date)}
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full border border-live/45 bg-live/12 px-2 py-0.5 text-[10px] font-bold uppercase text-live">
                    {GIG_STATUS_LABEL[item.status]}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </Card>
      </div>
    );
  }

  const payout =
    typeof gig.guaranteeOrSplitEst === "number" && Number.isFinite(gig.guaranteeOrSplitEst)
      ? gig.guaranteeOrSplitEst
      : Math.max(0, Number.isFinite(gig.fee) ? gig.fee : 0);
  const yieldEst = computePreShowYield({
    guaranteeOrSplitEst: payout,
    estAttendance: gig.estAttendance ?? 0,
    merchPerHeadEst: gig.merchPerHeadEst ?? 0,
    roadAndRoomCostEst: gig.roadAndRoomCostEst ?? 0,
  });

  const timeline = [
    { label: "Load-in", value: gig.loadInTime?.trim() || "TBD" },
    { label: "Soundcheck", value: gig.soundcheckTime?.trim() || "TBD" },
    { label: "Doors", value: gig.doorsTime?.trim() || "TBD" },
    { label: "Set time", value: gig.setTime?.trim() || "TBD" },
    { label: "Curfew", value: gig.curfewTime?.trim() || "TBD" },
  ];

  const advanceEmail = buildVenueAdvanceEmail(gig, profile.artistName);
  const callSheetText = buildBandCallSheetText(gig);
  const hud = computeShowDayHudState(gig, nowMs);
  const mapsQuery = [gig.venueAddress?.trim() || gig.venue?.trim() || gig.name, gig.city?.trim()]
    .filter(Boolean)
    .join(", ");
  const contactText = gig.productionContact?.trim() || gig.outreachContact?.trim() || "";
  const phoneMatch = /(\+?1?[\s.-]?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4})/.exec(contactText);
  const cleanPhone = phoneMatch ? phoneMatch[1].replace(/[^\d+]/g, "") : null;

  return (
    <div className="mx-auto max-w-4xl space-y-4 print:max-w-none print:space-y-3 print:text-black">
      {/* Action Bar (hidden when printing) */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#1B365D] bg-[#0A0C10]/90 p-3 print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/gigs"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-line-strong bg-bg/70 px-3 text-xs font-semibold text-fg hover:border-[#FF5A1F]"
          >
            <ArrowLeft className="size-3.5" /> Back to Gigs
          </Link>
          <button
            type="button"
            onClick={() => openGig(gig.id)}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-line-strong bg-surface-2 px-3 text-xs font-semibold text-fg hover:border-[#FF5A1F]"
          >
            <FileText className="size-3.5" /> Edit in GigDrawer
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => copyText("call", callSheetText, "Band call-sheet")}
            className={cn(
              "inline-flex min-h-10 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors",
              copiedKind === "call"
                ? "border-live/60 bg-live/15 text-live"
                : "border-line-strong bg-surface-2 text-fg hover:border-[#FF5A1F]",
            )}
          >
            {copiedKind === "call" ? <Check className="size-3.5" /> : <ClipboardCopy className="size-3.5" />}
            {copiedKind === "call" ? "Copied!" : "Copy Band Call-Sheet"}
          </button>
          <button
            type="button"
            onClick={() => copyText("advance", advanceEmail, "Venue advance email")}
            className={cn(
              "inline-flex min-h-10 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors",
              copiedKind === "advance"
                ? "border-live/60 bg-live/15 text-live"
                : "border-line-strong bg-surface-2 text-fg hover:border-[#FF5A1F]",
            )}
          >
            {copiedKind === "advance" ? <Check className="size-3.5" /> : <Mail className="size-3.5" />}
            {copiedKind === "advance" ? "Copied!" : "Copy Advance Email"}
          </button>
          <button
            type="button"
            aria-pressed={redMode}
            onClick={() => setRedMode((v) => !v)}
            className={cn(
              "inline-flex min-h-10 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors",
              redMode
                ? "border-red-500/70 bg-red-950 text-red-300"
                : "border-line-strong bg-surface-2 text-fg hover:border-red-500/60",
            )}
          >
            <Eye className="size-3.5" /> {redMode ? "Stage Red: ON" : "Backstage Red"}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#FF5A1F] px-3.5 text-xs font-bold text-white hover:bg-[#D35400]"
          >
            <Printer className="size-3.5" /> Print / Save PDF
          </button>
        </div>
      </div>

      {/* Live Show Day Countdown HUD */}
      {hud.nextLabel && hud.countdownText ? (
        <section
          aria-label="Live show day countdown"
          className={cn(
            "rounded-2xl border p-4 print:hidden",
            redMode
              ? "border-red-900/80 bg-[#140404] text-red-300"
              : "border-[#FF5A1F]/45 bg-[#0A0C10]/95 text-fg",
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  "size-2 animate-pulse rounded-full",
                  redMode ? "bg-red-500" : "bg-[#FF5A1F]",
                )}
              />
              <span className="text-[11px] font-bold uppercase tracking-[0.18em]">
                Next Milestone · {hud.nextLabel}
              </span>
            </div>
            <div className="tabular font-display text-xl font-extrabold tracking-tight">
              {hud.countdownText}
            </div>
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-bg/80">
            <div
              className={cn(
                "h-full rounded-full transition-[width]",
                redMode ? "bg-red-500" : "bg-[#FF5A1F]",
              )}
              style={{ width: `${Math.max(6, hud.progressPercent)}%` }}
            />
          </div>
        </section>
      ) : null}

      {/* Printable Road Day Sheet Surface */}
      <article
        className={cn(
          "space-y-4 rounded-2xl border p-5 shadow-card sm:p-6 print:rounded-none print:border-neutral-300 print:bg-white print:p-4 print:text-black print:shadow-none",
          redMode
            ? "border-red-900/80 bg-[#140404] text-red-200 [&_*]:!border-red-950/80"
            : "border-[#1B365D] bg-[#0A0C10]/95",
        )}
      >
        {/* Header */}
        <header className="flex flex-col gap-3 border-b border-line pb-4 sm:flex-row sm:items-start sm:justify-between print:break-inside-avoid print:border-neutral-300">
          <div className="flex min-w-0 items-start gap-3">
            <BrandLogo
              variant="mark"
              className="size-10 shrink-0 text-fg print:text-[#0A0C10]"
            />
            <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#FF5A1F] print:text-neutral-700">
              Road Day Sheet {profile.artistName ? `· ${profile.artistName}` : ""}
            </div>
            <h1 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-fg sm:text-3xl print:text-black">
              {gig.venue || gig.name}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-soft print:text-neutral-700">
              <span className="inline-flex items-center gap-1 font-semibold">
                <MapPin className="size-3.5 text-[#FF5A1F] print:text-neutral-700" />
                {gig.city || "City TBD"}
              </span>
              {gig.corridor ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{gig.corridor}</span>
                </>
              ) : null}
              {gig.runLabel ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-info print:text-black">{gig.runLabel}</span>
                </>
              ) : null}
            </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-start gap-1.5 sm:items-end">
            <div className="tabular font-display text-lg font-extrabold text-fg print:text-black">
              {longDate(gig.date)}
            </div>
            <div className="flex flex-wrap gap-1.5">
              <span className="rounded-full border border-live/45 bg-live/12 px-2.5 py-0.5 text-[11px] font-bold uppercase text-live print:border-neutral-400 print:bg-neutral-100 print:text-black">
                {gig.bookingStage ? BOOKING_STAGE_LABEL[gig.bookingStage] : GIG_STATUS_LABEL[gig.status]}
              </span>
              {gig.billRole ? (
                <span className="rounded-full border border-line bg-bg/70 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-soft print:border-neutral-400 print:bg-white print:text-black">
                  {gig.billRole.replace("_", " ")}
                </span>
              ) : null}
            </div>
          </div>
        </header>

        {/* Chronological Run-of-Show Timeline */}
        <section aria-label="Run of show timeline" className="print:break-inside-avoid">
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted print:text-neutral-700">
            <Clock className="size-3.5 text-[#FF5A1F] print:text-neutral-700" /> Run of Show
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {timeline.map((slot) => (
              <div
                key={slot.label}
                className="rounded-xl border border-line bg-bg/80 p-3 text-center print:border-neutral-300 print:bg-neutral-50"
              >
                <div className="text-[10px] font-semibold uppercase tracking-wide text-muted print:text-neutral-600">
                  {slot.label}
                </div>
                <div className="tabular mt-1 font-display text-base font-extrabold text-fg print:text-black">
                  {slot.value}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Venue & Production Logistics */}
        <section aria-label="Venue and production logistics" className="grid gap-3 sm:grid-cols-2 print:break-inside-avoid">
          <div className="rounded-xl border border-line bg-bg/75 p-4 print:border-neutral-300 print:bg-white">
            <div className="text-[10px] font-bold uppercase tracking-wider text-muted print:text-neutral-600">
              Venue address
            </div>
            <p className="mt-1 text-sm font-semibold text-fg print:text-black">
              {gig.venueAddress?.trim() || "Add street address in GigDrawer Section 5"}
            </p>
            {mapsQuery ? (
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsQuery)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#FF5A1F]/50 bg-[#FF5A1F]/12 px-3 text-xs font-bold text-[#ffb088] hover:bg-[#FF5A1F]/20 print:hidden"
              >
                <Navigation className="size-3.5" /> Open in Maps ↗
              </a>
            ) : null}
            <div className="mt-3 text-[10px] font-bold uppercase tracking-wider text-muted print:text-neutral-600">
              Parking &amp; load-in notes
            </div>
            <p className="mt-1 text-xs leading-relaxed text-soft print:text-neutral-800">
              {gig.parkingLoadInNotes?.trim() || "Confirm load-in entrance & van/trailer parking with PM."}
            </p>
          </div>

          <div className="rounded-xl border border-line bg-bg/75 p-4 print:border-neutral-300 print:bg-white">
            <div className="text-[10px] font-bold uppercase tracking-wider text-muted print:text-neutral-600">
              Production &amp; settlement contact
            </div>
            <p className="mt-1 text-sm font-semibold text-fg print:text-black">
              {contactText || "TBD — confirm on advance"}
            </p>
            {cleanPhone ? (
              <div className="mt-2 flex flex-wrap gap-2 print:hidden">
                <a
                  href={`tel:${cleanPhone}`}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-live/50 bg-live/12 px-3 text-xs font-bold text-live hover:bg-live/20"
                >
                  <Phone className="size-3.5" /> Call
                </a>
                <a
                  href={`sms:${cleanPhone}`}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line-strong bg-surface-2 px-3 text-xs font-semibold text-fg hover:border-[#FF5A1F]"
                >
                  <MessageSquare className="size-3.5" /> Text
                </a>
              </div>
            ) : null}
            <div className="mt-3 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-muted print:text-neutral-600">
              <Wifi className="size-3" /> Backline &amp; Wi-Fi
            </div>
            <p className="mt-1 text-xs leading-relaxed text-soft print:text-neutral-800">
              {gig.backlineWifiNotes?.trim() || "Confirm shared backline, drum kit, and venue Wi-Fi."}
            </p>
            <div className="mt-3 text-[10px] font-bold uppercase tracking-wider text-muted print:text-neutral-600">
              Guest list &amp; hospitality
            </div>
            <p className="mt-1 text-xs leading-relaxed text-soft print:text-neutral-800">
              {gig.guestListHospitality?.trim() || "Confirm guest list cap, buyout, and green room."}
            </p>
          </div>
        </section>

        {/* Deal & Readiness Snapshot */}
        <section
          aria-label="Deal and readiness snapshot"
          className="rounded-xl border border-line bg-bg/75 p-4 print:break-inside-avoid print:border-neutral-300 print:bg-neutral-50"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted print:text-neutral-700">
              <ShieldCheck className="size-3.5 text-[#FF5A1F] print:text-neutral-700" /> Deal &amp; Readiness Snapshot
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: "EPK ready", ok: Boolean(gig.epkReady) },
                { label: "Tech plot ready", ok: Boolean(gig.techPlotReady) },
                { label: "Routing checked", ok: Boolean(gig.routingChecked) },
              ].map((badge) => (
                <span
                  key={badge.label}
                  className={cn(
                    "rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase",
                    badge.ok
                      ? "border-live/50 bg-live/15 text-live print:border-neutral-500 print:bg-white print:text-black"
                      : "border-line bg-surface text-muted print:border-neutral-300 print:text-neutral-500",
                  )}
                >
                  {badge.ok ? "✓ " : "○ "}
                  {badge.label}
                </span>
              ))}
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <div className="text-[10px] font-semibold uppercase text-muted print:text-neutral-600">
                Deal / payout est.
              </div>
              <div className="tabular mt-0.5 text-sm font-bold text-fg print:text-black">
                {money(yieldEst.payoutEst)}
                {gig.dealType ? ` · ${gig.dealType.replace("_", " ")}` : ""}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-semibold uppercase text-muted print:text-neutral-600">
                Forecast net yield
              </div>
              <div
                className={cn(
                  "tabular mt-0.5 text-sm font-bold print:text-black",
                  yieldEst.netYieldEst >= 0 ? "text-live" : "text-danger",
                )}
              >
                {yieldEst.netYieldEst >= 0 ? "+" : "-"}
                {money(Math.abs(yieldEst.netYieldEst))}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-semibold uppercase text-muted print:text-neutral-600">
                Break-even heads
              </div>
              <div className="tabular mt-0.5 text-sm font-bold text-fg print:text-black">
                {yieldEst.breakEvenAttendance === null ? "N/A" : yieldEst.breakEvenAttendance}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-semibold uppercase text-muted print:text-neutral-600">
                Road &amp; room est.
              </div>
              <div className="tabular mt-0.5 text-sm font-bold text-fg print:text-black">
                {money(yieldEst.roadAndRoomCostEst)}
              </div>
            </div>
          </div>
          {gig.notes?.trim() ? (
            <p className="mt-3 border-t border-line/70 pt-2.5 text-xs text-soft print:border-neutral-300 print:text-neutral-700">
              <span className="font-semibold">Show notes:</span> {gig.notes}
            </p>
          ) : null}
        </section>

        <footer className="flex items-center justify-between pt-1 text-[10px] text-muted print:text-neutral-600">
          <span>Primal Directive · Touring Day Sheet</span>
          <span>Advance emails are human-reviewed only · never auto-sent</span>
        </footer>
      </article>
    </div>
  );
}
