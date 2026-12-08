import { useEffect, useState } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  Banknote,
  CalendarDays,
  ListChecks,
  Music2,
  Plus,
  Menu,
  Radio,
  Search,
  Send,
  X,
  Route as RouteIcon,
  ShoppingBag,
  Sparkles,
  UserRound,
  Users,
} from "lucide-react";
import {
  CommandDrawer,
  GigDrawer,
  MoneyDrawer,
  PersonDrawer,
  ProfileDrawer,
} from "@/components/forms";
import { BrandLogo } from "@/components/brand-logo";
import { redeemBetaInvite } from "@/lib/beta-invite";
import { DurableSync } from "@/components/durable-sync";
import { SignInButtons, SignInGate, UserButton } from "@/lib/auth/gates";
import { todayLabel } from "@/lib/format";
import { useMusician } from "@/lib/store";
import { cn } from "@/lib/utils";

const NAV_GROUPS = [
  {
    label: "Booking",
    items: [
      { to: "/", label: "Command Center", icon: Sparkles },
      { to: "/signals", label: "Signals", icon: Radio },
      { to: "/gigs", label: "Gigs", icon: Music2 },
      { to: "/outreach", label: "Outreach", icon: Send },
      { to: "/tour", label: "Tour", icon: RouteIcon },
    ],
  },
  {
    label: "Operations",
    items: [
      { to: "/calendar", label: "Calendar", icon: CalendarDays },
      { to: "/tasks", label: "Tasks", icon: ListChecks },
      { to: "/people", label: "People", icon: Users },
    ],
  },
  {
    label: "Business",
    items: [
      { to: "/money", label: "Money", icon: Banknote },
      { to: "/merch", label: "Merch", icon: ShoppingBag },
      { to: "/account", label: "Account & billing", icon: UserRound },
    ],
  },
] as const;

type NavItem = (typeof NAV_GROUPS)[number]["items"][number];
const NAV: readonly NavItem[] = [
  ...NAV_GROUPS[0].items,
  ...NAV_GROUPS[1].items,
  ...NAV_GROUPS[2].items,
];

function SignInScreen() {
  return (
    <div className="grid min-h-dvh place-items-center px-5 py-10">
      <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-card">
        <div className="mb-5 flex justify-center">
          <BrandLogo variant="stacked" className="text-fg" />
        </div>
        <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight">
          Your command center.
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Sign in to access your private pipeline, gigs, people, calendar, money,
          Advisor, Tour, Merch, and Tasks. Each account gets its own workspace data.
        </p>
        <p className="mt-3 rounded-lg border border-[#FF5A1F]/30 bg-[#FF5A1F]/10 px-3 py-2 text-[11px] font-semibold text-[#ffb088]">
          Friends beta · Full workspace access, no payment required.
        </p>
        <div className="mt-6">
          <SignInButtons />
        </div>
        <p className="mt-5 text-center text-[11px] text-muted">
          Your workspace is private to your account.
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-x-5 gap-y-2 text-xs text-accent"><Link to="/check">Free settlement check</Link><Link to="/pricing">Plans</Link><Link to="/compare">Compare</Link><Link to="/help">Help</Link><Link to="/legal">Privacy</Link></div>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandSearchOpen, setCommandSearchOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState("");
  const [commandIdx, setCommandIdx] = useState(0);
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const profile = useMusician((s) => s.profile);
  const gigs = useMusician((s) => s.gigs);
  const people = useMusician((s) => s.people);
  const setComposer = useMusician((s) => s.setComposer);
  const openGig = useMusician((s) => s.openGig);
  const openPerson = useMusician((s) => s.openPerson);
  const openMoney = useMusician((s) => s.openMoney);
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileMenuOpen]);
  // Self-serve invite: `?invite=CODE` stores the HTTP-only invite cookie via a
  // server fn, then the query param is stripped so it never lingers in the URL.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("invite");
    if (!code) return;
    params.delete("invite");
    const query = params.toString();
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`,
    );
    void redeemBetaInvite({ data: { code } }).catch(() => {});
  }, []);
  useEffect(() => {
    const onShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandSearchOpen((open) => !open);
      } else if (event.key === "Escape") {
        setCommandSearchOpen(false);
      }
    };
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, []);
  const trimmedCommandQuery = commandQuery.trim().toLowerCase();
  const commandMatches = NAV.filter((item) =>
    item.label.toLowerCase().includes(trimmedCommandQuery),
  );
  const gigMatches = trimmedCommandQuery
    ? gigs
        .filter((g) =>
          [g.venue, g.name, g.city, g.corridor ?? ""]
            .join(" ")
            .toLowerCase()
            .includes(trimmedCommandQuery),
        )
        .slice(0, 5)
    : gigs.slice(0, 3);
  const peopleMatches = trimmedCommandQuery
    ? people
        .filter((p) =>
          [p.name, p.role, p.city, p.contact].join(" ").toLowerCase().includes(trimmedCommandQuery),
        )
        .slice(0, 4)
    : [];
  const paletteEntries: Array<
    | { kind: "page"; key: string; to: NavItem["to"] }
    | { kind: "gig"; key: string; id: string }
    | { kind: "person"; key: string; id: string }
  > = [
    ...commandMatches.map((item) => ({ kind: "page" as const, key: `page:${item.to}`, to: item.to })),
    ...gigMatches.map((g) => ({ kind: "gig" as const, key: `gig:${g.id}`, id: g.id })),
    ...peopleMatches.map((p) => ({ kind: "person" as const, key: `person:${p.id}`, id: p.id })),
  ];
  const safeCommandIdx =
    paletteEntries.length === 0 ? -1 : Math.min(commandIdx, paletteEntries.length - 1);
  const activePaletteKey = safeCommandIdx >= 0 ? paletteEntries[safeCommandIdx]?.key : null;

  function runPaletteEntry(entry: (typeof paletteEntries)[number]) {
    setCommandSearchOpen(false);
    setCommandQuery("");
    setCommandIdx(0);
    setMobileMenuOpen(false);
    if (entry.kind === "page") void navigate({ to: entry.to });
    else if (entry.kind === "gig") openGig(entry.id);
    else openPerson(entry.id);
  }
  const pageTitle =
    NAV.find((n) => (n.to === "/" ? pathname === "/" : pathname.startsWith(n.to)))?.label ??
    "Command";

  function onFab() {
    if (pathname.startsWith("/gigs") || pathname.startsWith("/calendar")) openGig();
    else if (pathname.startsWith("/people")) openPerson();
    else if (pathname.startsWith("/money")) openMoney();
    else setComposer({ commandOpen: true });
  }

  const isPublicPath =
    ["/demo", "/pricing", "/help", "/legal", "/check", "/compare"].includes(pathname) ||
    pathname.startsWith("/join/");
  if (isPublicPath) return <>{children}</>;

  return (
    <SignInGate fallback={<SignInScreen />}>
      <div className="min-h-dvh md:flex">
        <DurableSync />
        <aside className="hidden w-64 shrink-0 flex-col border-r border-line bg-[#0b1016]/95 shadow-[12px_0_60px_#0002] md:flex print:hidden">
          <div className="relative overflow-hidden px-5 pt-8 pb-7"><div aria-hidden="true" className="pointer-events-none absolute inset-0 command-glow" /><div className="relative">
            <BrandLogo variant="horizontal" className="text-fg" />
            <div className="mt-5 flex items-center gap-2 text-[10px] font-bold tracking-[.15em] text-live"><span className="size-1.5 rounded-full bg-live shadow-[0_0_12px_#55d49a]" /> YOUR OPERATIONS HUB</div></div>
          </div>
          <nav className="flex flex-1 flex-col gap-4 overflow-y-auto px-3 pb-3">
            {NAV_GROUPS.map((group) => (
              <div key={group.label} className="space-y-1">
                <div className="px-4 pb-1 text-[10px] font-bold uppercase tracking-[0.16em] text-muted/75">
                  {group.label}
                </div>
                {group.items.map((item) => {
                  const active = item.to === "/" ? pathname === "/" : pathname.startsWith(item.to);
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "command-link flex h-10 items-center gap-3 rounded-lg px-4 text-sm font-semibold transition-colors",
                        active ? "bg-accent/10 text-accent ring-1 ring-accent/20" : "text-muted hover:bg-surface hover:text-fg",
                      )}
                    >
                      <item.icon className="size-4" strokeWidth={1.75} />
                      {item.label}
                    </Link>
                  );
                })}
              </div>
            ))}
          </nav>
          <div className="m-3 rounded-md border border-line p-3">
            <button
              type="button"
              onClick={() => setComposer({ profileOpen: true })}
              className="flex w-full items-center gap-3 text-left hover:opacity-90"
            >
              <UserRound className="size-4 shrink-0 text-muted" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">
                  {profile.artistName || "Artist profile"}
                </span>
                <span className="block truncate text-[11px] text-muted">
                  {profile.city || "Set your home market"}
                </span>
              </span>
            </button>
            <div className="mt-3 border-t border-line pt-3">
              <UserButton />
            </div>
          </div>
        </aside>

        <div className="flex min-h-dvh min-w-0 flex-1 flex-col">
          <header className="relative isolate overflow-hidden border-b border-line/60 bg-bg/75 px-4 py-3 backdrop-blur-xl md:px-8 md:py-5 print:hidden">
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 command-grid" /><div aria-hidden="true" className="pointer-events-none absolute inset-0 command-glow" /><div className="relative mx-auto flex max-w-7xl items-end justify-between gap-4">
              <div>
                
                <div className="mb-1 hidden items-center gap-2 md:flex"><span className="h-px w-6 bg-accent" /><span className="command-kicker text-accent">Artist operations / {pageTitle}</span></div><h1 className="font-display text-2xl font-extrabold tracking-tight md:text-3xl">
                  {pathname === "/" ? "Command Center" : pageTitle}
                </h1>
                <div className="mt-1 hidden text-xs text-muted md:block">{todayLabel()}</div>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => {setCommandQuery("");setCommandSearchOpen(true);}} aria-label="Search workspace" className="flex min-h-11 items-center gap-2 rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-muted transition-colors hover:border-accent/40 hover:text-fg"><Search className="size-4" /><span className="hidden lg:inline">Search workspace</span><kbd className="hidden rounded border border-line px-1.5 py-0.5 text-[10px] lg:inline">⌘ K</kbd></button>
                <button type="button" onClick={() => setMobileMenuOpen(true)} aria-label="Open navigation" aria-expanded={mobileMenuOpen} className="flex size-11 items-center justify-center rounded-xl border border-line bg-surface md:hidden"><Menu className="size-5" /></button>
                <button
                  type="button"
                  onClick={() => setComposer({ profileOpen: true })}
                  className="flex size-11 items-center justify-center rounded-full border border-line bg-surface md:hidden"
                  aria-label="Artist profile"
                >
                  <UserRound className="size-4" />
                </button>
              </div>
            </div>
          </header>

          <main
            className={cn(
              "mx-auto w-full max-w-7xl flex-1 px-4 pt-4 pb-28 md:px-8 md:pt-6 md:pb-10 print:max-w-none print:p-0",
              pathname === "/" && "flex flex-col pb-24 md:pb-8",
            )}
          >
            {children}
          </main>
        </div>

        {commandSearchOpen && (
          <div className="fixed inset-0 z-[70] flex items-start justify-center bg-black/75 px-4 pt-[min(15vh,120px)] backdrop-blur-sm" onMouseDown={(event) => {if (event.target === event.currentTarget) setCommandSearchOpen(false);}}>
            <section role="dialog" aria-modal="true" aria-label="Workspace command search" className="w-full max-w-lg overflow-hidden rounded-2xl border border-line-strong bg-surface shadow-2xl">
              <div className="flex items-center gap-3 border-b border-line px-4 py-3"><Search className="size-5 text-accent"/><input autoFocus aria-label="Search pages, gigs, and contacts" placeholder="Jump to page, venue, gig, or contact…" value={commandQuery} onChange={(event) => {setCommandQuery(event.target.value);setCommandIdx(0);}} onKeyDown={(event) => {if (event.key === "ArrowDown") {event.preventDefault();setCommandIdx((i) => Math.min(paletteEntries.length - 1, i + 1));} else if (event.key === "ArrowUp") {event.preventDefault();setCommandIdx((i) => Math.max(0, i - 1));} else if (event.key === "Enter" && safeCommandIdx >= 0 && paletteEntries[safeCommandIdx]) {event.preventDefault();runPaletteEntry(paletteEntries[safeCommandIdx]);}}} className="min-h-10 min-w-0 flex-1 bg-transparent text-sm text-fg outline-none placeholder:text-muted"/><button type="button" aria-label="Close workspace search" onClick={() => setCommandSearchOpen(false)} className="rounded-lg p-2 text-muted hover:bg-bg hover:text-fg"><X className="size-4"/></button></div>
              <nav aria-label="Workspace search results" className="max-h-[min(60vh,480px)] space-y-2 overflow-y-auto p-2">
                {commandMatches.length > 0 && (
                  <div>
                    <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-muted">Pages</div>
                    {commandMatches.map((item) => <Link key={item.to} to={item.to} onClick={() => {setCommandSearchOpen(false);setCommandQuery("");setCommandIdx(0);setMobileMenuOpen(false);}} className={cn("flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold text-fg transition-colors hover:bg-accent/10 hover:text-accent", activePaletteKey === `page:${item.to}` && "bg-accent/15 text-accent")}><item.icon className="size-4 text-accent"/>{item.label}</Link>)}
                  </div>
                )}
                {gigMatches.length > 0 && (
                  <div>
                    <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-muted">Gigs &amp; leads</div>
                    {gigMatches.map((g) => (
                      <button key={g.id} type="button" onClick={() => {setCommandSearchOpen(false);setCommandQuery("");setCommandIdx(0);openGig(g.id);}} className={cn("flex min-h-11 w-full items-center justify-between gap-2 rounded-xl px-3 text-left text-sm font-semibold text-fg transition-colors hover:bg-accent/10 hover:text-accent", activePaletteKey === `gig:${g.id}` && "bg-accent/15 text-accent")}>
                        <span className="flex min-w-0 items-center gap-2.5"><Music2 className="size-4 shrink-0 text-accent"/><span className="truncate">{g.venue || g.name}</span></span>
                        <span className="shrink-0 text-[11px] font-normal text-muted">{g.city || g.status}</span>
                      </button>
                    ))}
                  </div>
                )}
                {peopleMatches.length > 0 && (
                  <div>
                    <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-muted">Contacts</div>
                    {peopleMatches.map((p) => (
                      <button key={p.id} type="button" onClick={() => {setCommandSearchOpen(false);setCommandQuery("");setCommandIdx(0);openPerson(p.id);}} className={cn("flex min-h-11 w-full items-center justify-between gap-2 rounded-xl px-3 text-left text-sm font-semibold text-fg transition-colors hover:bg-accent/10 hover:text-accent", activePaletteKey === `person:${p.id}` && "bg-accent/15 text-accent")}>
                        <span className="flex min-w-0 items-center gap-2.5"><Users className="size-4 shrink-0 text-accent"/><span className="truncate">{p.name}</span></span>
                        <span className="shrink-0 text-[11px] font-normal text-muted">{p.city || p.role}</span>
                      </button>
                    ))}
                  </div>
                )}
                {!trimmedCommandQuery && (
                  <div>
                    <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-muted">Quick actions</div>
                    <div className="grid grid-cols-3 gap-1.5 px-2 pt-1">
                      <button type="button" onClick={() => {setCommandSearchOpen(false);openGig();}} className="rounded-lg border border-line bg-bg/70 px-2.5 py-2 text-xs font-semibold text-fg hover:border-accent/50">+ New gig</button>
                      <button type="button" onClick={() => {setCommandSearchOpen(false);openPerson();}} className="rounded-lg border border-line bg-bg/70 px-2.5 py-2 text-xs font-semibold text-fg hover:border-accent/50">+ Contact</button>
                      <button type="button" onClick={() => {setCommandSearchOpen(false);openMoney();}} className="rounded-lg border border-line bg-bg/70 px-2.5 py-2 text-xs font-semibold text-fg hover:border-accent/50">+ Money</button>
                    </div>
                  </div>
                )}
                {commandMatches.length === 0 && gigMatches.length === 0 && peopleMatches.length === 0 && <p className="px-3 py-6 text-center text-sm text-muted">No matching pages, gigs, or contacts</p>}
              </nav>
              <p className="border-t border-line px-4 py-3 text-[11px] text-muted">Search pages, saved gigs, and contacts, or trigger quick actions. Press Esc to close.</p>
            </section>
          </div>
        )}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm md:hidden" onClick={() => setMobileMenuOpen(false)}>
            <nav aria-label="Mobile navigation" className="h-full w-[min(85vw,340px)] overflow-y-auto border-r border-line bg-bg p-5 shadow-2xl" onClick={(event) => event.stopPropagation()}>
              <div className="mb-8 flex items-center justify-between">
                <BrandLogo variant="horizontal" className="text-fg" />
                <button type="button" aria-label="Close navigation" onClick={() => setMobileMenuOpen(false)} className="rounded-xl border border-line p-2"><X className="size-5" /></button>
              </div>
              <div className="flex flex-col gap-1">
                {NAV.map((item) => {
                  const active = item.to === "/" ? pathname === "/" : pathname.startsWith(item.to);
                  return <Link key={item.to} to={item.to} onClick={() => setMobileMenuOpen(false)} aria-current={active ? "page" : undefined} className={cn("flex min-h-12 items-center gap-3 rounded-xl px-4 text-sm font-semibold", active ? "bg-accent/10 text-accent" : "text-muted hover:bg-surface hover:text-fg")}><item.icon className="size-5" />{item.label}</Link>;
                })}
              </div>
              <div className="mt-8 border-t border-line pt-5"><UserButton /></div>
            </nav>
          </div>
        )}

        <nav aria-label="Quick navigation" className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-bg/95 backdrop-blur-xl md:hidden print:hidden">
          <div className="mx-auto grid w-full max-w-lg grid-cols-5 px-1 pb-[env(safe-area-inset-bottom)]">
            {NAV.filter((item) => ["/", "/signals", "/gigs", "/calendar"].includes(item.to)).map((item) => {
              const active = item.to === "/" ? pathname === "/" : pathname.startsWith(item.to);
              return <Link key={item.to} to={item.to} aria-current={active ? "page" : undefined} className={cn("flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 px-1 text-[10px] font-semibold", active ? "text-accent" : "text-muted")}><item.icon className="size-5" strokeWidth={active ? 2.4 : 1.8} /><span className="max-w-full truncate text-center">{item.to === "/" ? "Command" : item.label}</span></Link>;
            })}
            <button type="button" aria-label="Add" onClick={onFab} className="flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 text-xs font-semibold text-accent"><Plus className="size-5" /><span>Add</span></button>
          </div>
        </nav>

        <button
          type="button"
          onClick={onFab}
          className={cn(
            "fixed right-4 bottom-[4.75rem] z-30 size-14 items-center justify-center rounded-full bg-accent text-accent-fg shadow-[0_10px_30px_#0009] md:right-8 md:bottom-8 print:hidden",
            "hidden md:flex",
          )}
          aria-label="Add"
        >
          <Plus className="size-7" strokeWidth={2} />
        </button>

        <GigDrawer />
        <PersonDrawer />
        <MoneyDrawer />
        <ProfileDrawer />
        <CommandDrawer />
      </div>
    </SignInGate>
  );
}
