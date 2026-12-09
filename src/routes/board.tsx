import { BookingSummary } from "@/components/booking-summary";
import { ACTIVE_BOOKING_STATUSES } from "@/lib/types";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarDays, CheckCircle2, CircleAlert, Info, ListChecks, Target, ArrowRight, Plus } from "lucide-react";
import { Card, Eyebrow } from "@/components/ui/card";
import { StatusBadge } from "@/components/status-badge";
import { longDate, money, toIsoDay } from "@/lib/format";
import { deriveSignals } from "@/lib/signals";
import { buildDailyBriefing } from "@/lib/daily-briefing";
import { makeBriefingActionPrompt } from "@/lib/briefing-actions";
import {
  pipelineGigs,
  pipelineValue,
  sumMoney,
  useMusician,
  weightedValue,
} from "@/lib/store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/board")({ component: BoardPage });

/** Small (i) affordance; the explanation lives in the tooltip. */
function InfoTip({ text }: { text: string }) {
  return (
    <span
      title={text}
      aria-label={text}
      className="inline-flex cursor-help text-muted hover:text-fg"
    >
      <Info className="size-3.5" />
    </span>
  );
}

/** Compact single-row KPI strip (2x2 on mobile). */
export function KpiStrip() {
  const gigs = useMusician((s) => s.gigs);
  const moneyEntries = useMusician((s) => s.money);
  const collected = sumMoney(moneyEntries, "collected");
  const outstanding = sumMoney(moneyEntries, "outstanding");
  const costs = sumMoney(moneyEntries, "cost");
  const profit = collected - costs;
  const open = pipelineGigs(gigs);
  const items = [
    { label: "Collected", value: money(collected) },
    { label: "Outstanding", value: money(outstanding) },
    { label: "Open pipeline", value: `${money(pipelineValue(gigs))} · ${open.length}` },
    { label: "Weighted", value: money(Math.round(weightedValue(gigs))) },
    {
      label: "Real gig profit",
      value: money(profit),
      negative: profit < 0,
    },
  ];
  return (
    <section
      aria-label="Key figures"
      className="rounded-2xl border border-line bg-surface px-4 py-3"
    >
      <div className="grid grid-cols-2 gap-x-4 gap-y-2 lg:flex lg:flex-wrap lg:items-center lg:gap-x-7">
        {items.map((item) => (
          <div key={item.label} className="flex items-baseline gap-2">
            <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
              {item.label}
            </span>
            <span
              className={cn(
                "tabular text-sm font-extrabold",
                item.negative ? "text-danger" : "text-fg",
              )}
            >
              {item.value}
            </span>
          </div>
        ))}
        <Link
          to="/gigs"
          className="inline-flex items-center gap-1 text-xs font-bold text-accent hover:underline lg:ml-auto"
        >
          View pipeline <ArrowRight className="size-3.5" />
        </Link>
      </div>
    </section>
  );
}

export function BoardPage({ embedded = false }: { embedded?: boolean } = {}) {
  const gigs = useMusician((s) => s.gigs);
  const moneyEntries = useMusician((s) => s.money);
  const people = useMusician((s) => s.people);
  const tasks = useMusician((s) => s.tasks);
  const merchProducts = useMusician((s) => s.merchProducts);
  const open = pipelineGigs(gigs);
  const bookingLeads = gigs.filter((gig) => ACTIVE_BOOKING_STATUSES.includes(gig.status)).map((gig) => {
    const hasSource = Boolean(gig.researchSourceUrl);
    const researchOnly = gig.notes.includes("Unconfirmed research lead");
    const hasDate = gig.date.length === 10 && gig.date[4] === "-" && gig.date[7] === "-";
    const score = Math.min(100, Math.round((gig.conf || 0) * 35 + (hasSource ? 25 : 0) + (gig.fee > 0 && !researchOnly ? 20 : 0) + (hasDate && !researchOnly ? 10 : 0) + (gig.status !== "lead" ? 10 : 0)));
    return { gig, score, hasSource, researchOnly };
  }).sort((a, b) => b.score - a.score).slice(0, 6);
  const signals = deriveSignals(gigs, moneyEntries, people);
  const today = toIsoDay(new Date());
  const briefing = buildDailyBriefing({ gigs, tasks, money: moneyEntries, merchProducts }, today);
  const openTasks = tasks.filter((task) => task.status === "open");
  const overdueTasks = openTasks
    .filter((task) => task.dueDate < today)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const nextShow = gigs
    .filter(
      (gig) =>
        gig.status === "booked" &&
        /^\d{4}-\d{2}-\d{2}$/.test(gig.date) &&
        gig.date >= today,
    )
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  const nextShowAllTasks = nextShow
    ? tasks.filter((task) => task.gigId === nextShow.id)
    : [];
  const nextShowTaskPackCount = nextShowAllTasks.filter((task) =>
    typeof task.sourceKey === "string" && task.sourceKey.startsWith(`show:${nextShow.id}:`),
  ).length;
  const hasCompleteTaskPack = nextShowTaskPackCount >= 6;
  const nextShowTasks = nextShow
    ? openTasks
        .filter((task) => task.gigId === nextShow.id && task.dueDate <= nextShow.date)
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    : [];
  const latestCompletedShow = gigs
    .filter((gig) => gig.status === "completed" && /^\d{4}-\d{2}-\d{2}$/.test(gig.date))
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const settlementTask = latestCompletedShow
    ? tasks.find((task) => task.gigId === latestCompletedShow.id && task.sourceKey === `show:${latestCompletedShow.id}:reconcile:v1`)
    : undefined;
  const completedShowOutstanding = latestCompletedShow
    ? sumMoney(moneyEntries.filter((entry) => entry.gigId === latestCompletedShow.id), "outstanding")
    : 0;

  const completedTasks = tasks.filter((task) => task.status !== "open").length;
  const taskProgress = tasks.length ? Math.round((completedTasks / tasks.length) * 100) : 0;
  const topPriority = briefing[0];
  const isReadyOnly =
    briefing.length === 1 && briefing[0].id === "ready" && !nextShow && overdueTasks.length === 0;

  return (
    <div className={embedded ? "min-w-0 space-y-4" : "space-y-4"}>
      {!embedded ? <KpiStrip /> : null}
      <div className="grid gap-4 lg:grid-cols-12">
        <section
          aria-label="Action Plan"
          className="command-surface relative isolate overflow-hidden rounded-2xl p-5 lg:col-span-7"
        >
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 command-grid" />
          <div className="relative">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-display text-lg font-extrabold tracking-tight">
                Action Plan
                <InfoTip text="Prioritized from your saved bookings, tasks, finances, and inventory. Rule-based — not externally verified AI research. No messages are sent automatically." />
              </h2>
              <Link
                to="/tasks"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-[11px] font-bold text-soft hover:border-accent/50 hover:text-accent"
              >
                <ListChecks className="size-3.5" /> Review tasks
              </Link>
            </div>

            {isReadyOnly ? (
              <div className="mt-4 rounded-xl border border-dashed border-line p-5 text-center">
                <p className="text-sm text-soft">
                  Your workspace is ready. Add a booking opportunity or confirm a show to start
                  receiving actionable briefings.
                </p>
                <button
                  type="button"
                  onClick={() => useMusician.getState().openGig()}
                  className="mt-4 inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-accent px-4 text-xs font-bold text-accent-fg hover:bg-[#ff943f]"
                >
                  <Plus className="size-4" /> Add your first gig
                </button>
              </div>
            ) : (
              <>
                {topPriority ? (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-accent/30 bg-accent/[.07] px-4 py-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em] text-accent">
                        <Target className="size-3.5" /> Next best move · {topPriority.priority}
                      </div>
                      <h3 className="mt-1 text-sm font-bold">{topPriority.title}</h3>
                      <p className="mt-0.5 text-xs leading-relaxed text-muted">{topPriority.detail}</p>
                    </div>
                    <Link
                      to={topPriority.href}
                      className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-accent/40 bg-accent/10 px-3 text-[11px] font-bold text-accent hover:bg-accent/20"
                    >
                      Take action <ArrowRight className="size-3.5" />
                    </Link>
                  </div>
                ) : null}

                <ul className="mt-3 space-y-2">
                  {briefing.map((item) => (
                    <li key={item.id}>
                      <Link
                        to={item.href}
                        className="group flex items-start justify-between gap-3 rounded-xl border border-line bg-bg/80 px-3.5 py-2.5 transition-colors hover:border-accent/50"
                      >
                        <span className="min-w-0">
                          <span className="flex items-center gap-2">
                            <span
                              className={cn(
                                "size-1.5 shrink-0 rounded-full",
                                item.priority === "urgent" ? "bg-warn" : item.priority === "important" ? "bg-accent" : "bg-live",
                              )}
                            />
                            <span className="text-[9px] font-bold uppercase tracking-widest text-muted">
                              {item.priority}
                            </span>
                          </span>
                          <span className="mt-0.5 block text-[13px] font-bold">{item.title}</span>
                          <span className="mt-0.5 block text-xs leading-relaxed text-muted">{item.detail}</span>
                        </span>
                        <ArrowRight className="mt-1 size-3.5 shrink-0 text-muted group-hover:text-accent" />
                      </Link>
                    </li>
                  ))}
                </ul>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {briefing.slice(0, 3).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        window.sessionStorage.setItem("primal-briefing-prompt", makeBriefingActionPrompt(item));
                        window.location.assign("/");
                      }}
                      className="min-h-9 rounded-lg border border-accent/40 bg-accent/10 px-3 text-[11px] font-bold text-accent hover:bg-accent/20"
                    >
                      Plan: {item.title}
                    </button>
                  ))}
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-line/70 pt-3 text-xs text-muted">
                  <span>
                    Open tasks <span className="tabular font-bold text-fg">{openTasks.length}</span>
                  </span>
                  <span>
                    Overdue{" "}
                    <span className={cn("tabular font-bold", overdueTasks.length > 0 ? "text-warn" : "text-fg")}>
                      {overdueTasks.length}
                    </span>
                  </span>
                  <span>
                    Progress <span className="tabular font-bold text-fg">{taskProgress}%</span>
                    <span className="text-muted"> ({completedTasks}/{tasks.length})</span>
                  </span>
                </div>

                {nextShow ? (
                  <div className="mt-3 rounded-xl border border-line p-3.5">
                    <div className="flex items-start gap-2">
                      <CalendarDays className="mt-0.5 size-4 shrink-0 text-accent" />
                      <div className="min-w-0 flex-1">
                        <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
                          Next booked show · {longDate(nextShow.date)}
                        </div>
                        <div className="mt-0.5 truncate text-sm font-semibold">
                          {nextShow.venue || nextShow.name}
                          {nextShow.city ? <span className="font-normal text-muted"> · {nextShow.city}</span> : null}
                        </div>
                        {!hasCompleteTaskPack ? (
                          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                            <CircleAlert className="size-3.5 shrink-0 text-warn" />
                            <span className="text-muted">
                              Show checklist incomplete ({nextShowTaskPackCount}/6 tasks).
                            </span>
                            <Link to="/tasks" className="font-bold text-accent hover:underline">
                              Generate missing tasks
                            </Link>
                          </div>
                        ) : (
                          <div className="mt-2 flex items-center gap-2 text-xs text-muted">
                            {nextShowTasks.length === 0 ? (
                              <>
                                <CheckCircle2 className="size-3.5 text-live" />
                                <span>All pre-show tasks due by show day are complete.</span>
                              </>
                            ) : (
                              <>
                                <CircleAlert className="size-3.5 text-warn" />
                                <span>
                                  {nextShowTasks.length} preparation task{nextShowTasks.length === 1 ? "" : "s"} due by show day.
                                </span>
                              </>
                            )}
                          </div>
                        )}
                        {nextShowTasks.slice(0, 3).map((task) => (
                          <div key={task.id} className="mt-1.5 flex items-start justify-between gap-3 border-t border-line/60 pt-1.5 text-xs">
                            <span>{task.title}</span>
                            <span className="tabular shrink-0 text-muted">{longDate(task.dueDate)}</span>
                          </div>
                        ))}
                        <Link
                          to="/day-sheet"
                          search={{ gig: nextShow.id }}
                          className="mt-2 inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-accent px-3 text-[11px] font-bold text-accent-fg hover:bg-[#ff943f]"
                        >
                          Open Day Sheet <ArrowRight className="size-3.5" />
                        </Link>
                      </div>
                    </div>
                  </div>
                ) : null}

                {latestCompletedShow ? (
                  <div className="mt-3 rounded-xl border border-line p-3.5 text-xs">
                    <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
                      Latest completed show · settlement
                    </div>
                    <div className="mt-1 text-sm font-semibold">
                      {latestCompletedShow.venue || latestCompletedShow.name}
                      <span className="font-normal text-muted">
                        {" "}· {[latestCompletedShow.city, longDate(latestCompletedShow.date)].filter(Boolean).join(" · ")}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-start gap-2">
                      {!settlementTask ? (
                        <>
                          <CircleAlert className="mt-0.5 size-3.5 shrink-0 text-warn" />
                          <span className="text-muted">
                            Settlement checklist not found — generate the show task pack before treating this show as reconciled.
                          </span>
                        </>
                      ) : settlementTask.status === "open" ? (
                        <>
                          <CircleAlert className="mt-0.5 size-3.5 shrink-0 text-warn" />
                          <span className="text-muted">
                            Reconciliation still open
                            {completedShowOutstanding > 0
                              ? ` — ${money(completedShowOutstanding)} recorded outstanding.`
                              : "."}
                          </span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-live" />
                          <span className="text-muted">
                            Reconciliation marked complete
                            {completedShowOutstanding > 0
                              ? ` — ${money(completedShowOutstanding)} still outstanding; follow up on collection.`
                              : "."}
                          </span>
                        </>
                      )}
                    </div>
                    {(!settlementTask || settlementTask.status === "open" || completedShowOutstanding > 0) && (
                      <Link to="/tasks" className="mt-2 inline-flex min-h-9 items-center rounded-lg bg-accent px-3 text-[11px] font-bold text-accent-fg">
                        Review settlement tasks
                      </Link>
                    )}
                  </div>
                ) : null}

                {overdueTasks.length > 0 ? (
                  <div className="mt-3 space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-warn">Overdue actions</div>
                    {overdueTasks.slice(0, 3).map((task) => (
                      <div key={task.id} className="flex items-start justify-between gap-3 text-xs">
                        <span>{task.title}</span>
                        <span className="tabular shrink-0 text-warn">{longDate(task.dueDate)}</span>
                      </div>
                    ))}
                  </div>
                ) : null}
              </>
            )}
          </div>
        </section>

        <section
          aria-label="Booking intelligence"
          className="rounded-2xl border border-line bg-surface p-5 lg:col-span-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <Eyebrow>Booking Intelligence</Eyebrow>
              <h2 className="mt-1.5 flex items-center gap-2 font-display text-lg font-bold">
                Opportunity priorities
                <InfoTip text="Transparent readiness ranking from your saved pipeline. Score: confidence 35 pts, recorded research source 25, entered fee 20, entered date 10, progressed pipeline status 10. Scores are heuristic, not predicted booking probability, and do not validate sources, venue capacity, travel cost, or booking availability. Revenue and dates count only when entered as actual terms." />
              </h2>
            </div>
            <Link to="/gigs" className="rounded-lg border border-line px-3 py-2 text-xs font-semibold text-soft hover:text-accent">
              Manage opportunities →
            </Link>
          </div>
          {bookingLeads.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-line p-4 text-xs text-muted">
              No active booking opportunities yet. Research venues with the AI Advisor, verify the
              sources, and save qualified leads to begin prioritizing.
            </p>
          ) : (
            <div className="mt-4 grid gap-3">
              {bookingLeads.map(({ gig, score }) => (
                <button
                  type="button"
                  key={gig.id}
                  onClick={() => useMusician.getState().openGig(gig.id)}
                  className="rounded-xl border border-line bg-bg p-4 text-left transition-colors hover:border-accent/50"
                >
                  <div className="mb-3 flex items-center justify-between gap-2 text-xs text-muted">
                    <span>
                      Readiness estimate <span className="tabular font-bold text-fg">{score}/100</span>
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-wider">review required</span>
                  </div>
                  <BookingSummary gig={gig} today={today} />
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      <Eyebrow>Signals</Eyebrow>
      <Card>
        <div className="space-y-3">
          {signals.map((s, i) => (
            <Link
              key={s.id}
              to={s.href ?? "/board"}
              className={cn("block", i < signals.length - 1 && "border-b border-line pb-3")}
            >
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "size-1.5 rounded-full",
                    s.tone === "live" && "bg-live",
                    s.tone === "warn" && "bg-warn",
                    s.tone === "info" && "bg-info",
                  )}
                />
                <div className="text-sm font-semibold">{s.title}</div>
              </div>
              <p className="mt-1 pl-3.5 text-xs leading-relaxed text-muted">{s.detail}</p>
            </Link>
          ))}
        </div>
      </Card>

      <Eyebrow>Pipeline snapshot</Eyebrow>
      <Card className="p-0">
        {open.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted">No open gigs. Add an opportunity or ask the advisor.</p>
        ) : (
          open.slice(0, 5).map((g, i) => (
            <div
              key={g.id}
              className={cn(
                "flex items-center justify-between gap-3 px-4 py-3.5",
                i < Math.min(open.length, 5) - 1 && "border-b border-line",
              )}
            >
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold">{g.venue || g.name}</div>
                <div className="text-xs text-muted">{g.city}</div>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <span className="tabular text-sm font-semibold">{money(g.fee)}</span>
                <StatusBadge status={g.status} />
              </div>
            </div>
          ))
        )}
      </Card>
    </div>
  );
}
