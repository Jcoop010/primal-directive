/**
 * Pure touring intelligence helpers:
 * - Band-member settlement splits & shareable receipt formatter
 * - Historical Venue Memory aggregation from past settled/completed shows
 * - US touring-hub stop-to-stop drive distance, drive time, fuel & fatigue estimation
 * - RFC 5545 .ics calendar export for Apple/Google Calendar sync
 */
import type { Gig, Person } from "./types.ts";
import { computePostShowSettlement } from "./agent-signal-scoring.ts";

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export interface MemberSplitPayout {
  id: string;
  name: string;
  role: string;
  percent: number;
  amount: number;
}

export interface BandSettlementSplitResult {
  netYield: number;
  distributableNet: number;
  bandFundPercent: number;
  bandFundAmount: number;
  memberPayouts: MemberSplitPayout[];
  receiptText: string;
}

export function computeBandSettlementSplits(
  input: {
    venue: string;
    date?: string;
    actualPayout: number;
    actualMerchGross: number;
    actualRoadAndRoomCost: number;
    netYield: number;
    bandFundPercent?: number;
  },
  people: readonly Pick<Person, "id" | "name" | "role" | "settlementSharePercent">[],
): BandSettlementSplitResult {
  const netYield = round2(Number.isFinite(input.netYield) ? input.netYield : 0);
  const explicitMembers = people.filter(
    (p) => typeof p.settlementSharePercent === "number" && p.settlementSharePercent > 0,
  );
  const fallbackMembers =
    explicitMembers.length > 0
      ? explicitMembers
      : people.filter((p) => p.role === "band");

  const requestedBandFund =
    typeof input.bandFundPercent === "number" && Number.isFinite(input.bandFundPercent)
      ? Math.max(0, Math.min(100, input.bandFundPercent))
      : 20;

  if (netYield <= 0) {
    const receiptText = [
      `SETTLEMENT RECEIPT — ${input.venue || "Show"}${input.date ? ` (${input.date})` : ""}`,
      `Payout: $${round2(input.actualPayout).toFixed(2)} | Merch: $${round2(input.actualMerchGross).toFixed(2)} | Road/Room: -$${round2(input.actualRoadAndRoomCost).toFixed(2)}`,
      `Net Yield: -$${Math.abs(netYield).toFixed(2)} (shortfall — $0 member distribution)`,
    ].join("\n");
    return {
      netYield,
      distributableNet: 0,
      bandFundPercent: requestedBandFund,
      bandFundAmount: 0,
      memberPayouts: fallbackMembers.map((m) => ({
        id: m.id,
        name: m.name,
        role: m.role,
        percent: m.settlementSharePercent ?? 0,
        amount: 0,
      })),
      receiptText,
    };
  }

  let bandFundPercent = requestedBandFund;
  let memberPayouts: MemberSplitPayout[] = [];

  if (explicitMembers.length > 0) {
    const totalExplicitPct = explicitMembers.reduce(
      (sum, m) => sum + (m.settlementSharePercent ?? 0),
      0,
    );
    bandFundPercent = Math.max(0, round2(100 - totalExplicitPct));
    const scale = totalExplicitPct > 100 ? 100 / totalExplicitPct : 1;
    memberPayouts = explicitMembers.map((m) => {
      const pct = round2((m.settlementSharePercent ?? 0) * scale);
      return {
        id: m.id,
        name: m.name,
        role: m.role,
        percent: pct,
        amount: round2((netYield * pct) / 100),
      };
    });
  } else if (fallbackMembers.length > 0) {
    const remainingPct = Math.max(0, 100 - bandFundPercent);
    const eachPct = round2(remainingPct / fallbackMembers.length);
    memberPayouts = fallbackMembers.map((m) => ({
      id: m.id,
      name: m.name,
      role: m.role,
      percent: eachPct,
      amount: round2((netYield * eachPct) / 100),
    }));
  }

  const bandFundAmount = round2((netYield * bandFundPercent) / 100);
  const memberLines =
    memberPayouts.length > 0
      ? memberPayouts.map((m) => `- ${m.name} (${m.percent}%): $${m.amount.toFixed(2)}`)
      : ["- Add band members in People (with optional split %) to itemize payouts."];

  const receiptText = [
    `SETTLEMENT RECEIPT — ${input.venue || "Show"}${input.date ? ` (${input.date})` : ""}`,
    `Payout: $${round2(input.actualPayout).toFixed(2)} | Merch: $${round2(input.actualMerchGross).toFixed(2)} | Road/Room: -$${round2(input.actualRoadAndRoomCost).toFixed(2)}`,
    `Net Yield: +$${netYield.toFixed(2)}`,
    `Band Fund (${bandFundPercent}%): $${bandFundAmount.toFixed(2)}`,
    ...memberLines,
  ].join("\n");

  return {
    netYield,
    distributableNet: round2(netYield - bandFundAmount),
    bandFundPercent,
    bandFundAmount,
    memberPayouts,
    receiptText,
  };
}

export interface VenueMemorySummary {
  matchType: "venue" | "city";
  visitCount: number;
  lastDate: string;
  avgAttendance: number | null;
  avgMerchPerHead: number | null;
  lastNetYield: number | null;
  lastProductionContact: string | null;
  lastParkingNote: string | null;
  headline: string;
}

function normKey(value?: string | null): string {
  return (value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function buildVenueMemory(
  target: Pick<Gig, "id" | "venue" | "name" | "city">,
  allGigs: readonly Gig[],
): VenueMemorySummary | null {
  const venueKey = normKey(target.venue || target.name);
  const cityKey = normKey(target.city);
  if (!venueKey && !cityKey) return null;

  const historical = allGigs.filter((g) => {
    if (g.id === target.id) return false;
    const hasSettled =
      g.status === "completed" ||
      Boolean(g.settledAt) ||
      (typeof g.actualPayout === "number" && g.actualPayout > 0) ||
      (typeof g.actualAttendance === "number" && g.actualAttendance > 0);
    return hasSettled;
  });

  const venueMatches = venueKey
    ? historical.filter((g) => normKey(g.venue || g.name) === venueKey)
    : [];
  const cityMatches =
    venueMatches.length === 0 && cityKey
      ? historical.filter((g) => normKey(g.city) === cityKey)
      : [];

  const matches = venueMatches.length > 0 ? venueMatches : cityMatches;
  if (matches.length === 0) return null;

  const sorted = [...matches].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  const latest = sorted[0];

  const attendanceValues = sorted
    .map((g) => g.actualAttendance)
    .filter((n): n is number => typeof n === "number" && n > 0);
  const merchPerHeadValues = sorted
    .map((g) =>
      typeof g.actualAttendance === "number" &&
      g.actualAttendance > 0 &&
      typeof g.actualMerchGross === "number"
        ? g.actualMerchGross / g.actualAttendance
        : null,
    )
    .filter((n): n is number => n !== null);

  const avgAttendance =
    attendanceValues.length > 0
      ? Math.round(attendanceValues.reduce((s, n) => s + n, 0) / attendanceValues.length)
      : null;
  const avgMerchPerHead =
    merchPerHeadValues.length > 0
      ? round2(merchPerHeadValues.reduce((s, n) => s + n, 0) / merchPerHeadValues.length)
      : null;

  const latestSettlement = computePostShowSettlement({
    guaranteeOrSplitEst: latest.guaranteeOrSplitEst ?? latest.fee,
    estAttendance: latest.estAttendance ?? 0,
    merchPerHeadEst: latest.merchPerHeadEst ?? 0,
    roadAndRoomCostEst: latest.roadAndRoomCostEst ?? 0,
    actualPayout: latest.actualPayout,
    actualAttendance: latest.actualAttendance,
    actualMerchGross: latest.actualMerchGross,
    actualRoadAndRoomCost: latest.actualRoadAndRoomCost,
    settledAt: latest.settledAt,
  });

  const lastNetYield = latestSettlement.hasActuals ? latestSettlement.actualNetYield : null;
  const matchType = venueMatches.length > 0 ? "venue" : "city";
  const parts = [
    matchType === "venue"
      ? `Played ${sorted.length}x at ${latest.venue || latest.name}`
      : `Played ${sorted.length}x in ${latest.city}`,
    avgAttendance !== null ? `avg ${avgAttendance} heads` : null,
    avgMerchPerHead !== null ? `$${avgMerchPerHead.toFixed(2)}/head merch` : null,
    lastNetYield !== null
      ? `last net ${lastNetYield >= 0 ? "+" : "-"}$${Math.abs(lastNetYield).toFixed(0)}`
      : null,
  ].filter(Boolean);

  return {
    matchType,
    visitCount: sorted.length,
    lastDate: latest.date || "",
    avgAttendance,
    avgMerchPerHead,
    lastNetYield,
    lastProductionContact: latest.productionContact?.trim() || latest.outreachContact?.trim() || null,
    lastParkingNote: latest.parkingLoadInNotes?.trim() || null,
    headline: parts.join(" · "),
  };
}

const CITY_COORDS: Record<string, readonly [number, number]> = {
  // West Virginia & Appalachian Hub
  morgantown: [39.6295, -79.9559],
  "thomas wv": [39.1487, -79.4981],
  thomas: [39.1487, -79.4981],
  huntington: [38.4192, -82.4452],
  "charleston wv": [38.3498, -81.6326],
  wheeling: [40.064, -80.7209],
  shepherdstown: [39.4301, -77.8042],
  fayetteville: [38.0529, -81.104],
  // Pennsylvania, Virginia & DC
  pittsburgh: [40.4406, -79.9959],
  harrisburg: [40.2732, -76.8867],
  philadelphia: [39.9526, -75.1652],
  richmond: [37.5407, -77.436],
  charlottesville: [38.0293, -78.4767],
  roanoke: [37.271, -79.9414],
  "virginia beach": [36.8529, -75.978],
  norfolk: [36.8508, -76.2859],
  "washington dc": [38.9072, -77.0369],
  washington: [38.9072, -77.0369],
  baltimore: [39.2904, -76.6122],
  // Ohio, Kentucky, Indiana & Illinois
  columbus: [39.9612, -82.9988],
  cleveland: [41.4993, -81.6944],
  cincinnati: [39.1031, -84.512],
  akron: [41.0814, -81.519],
  dayton: [39.7589, -84.1916],
  louisville: [38.2527, -85.7585],
  lexington: [38.0406, -84.5037],
  covington: [39.0837, -84.5086],
  newport: [39.0914, -84.4958],
  indianapolis: [39.7684, -86.1581],
  bloomington: [39.1653, -86.5264],
  "fort wayne": [41.0793, -85.1394],
  chicago: [41.8781, -87.6298],
  champaign: [40.1164, -88.2434],
  // Tennessee, North Carolina & Southeast
  nashville: [36.1627, -86.7816],
  knoxville: [35.9606, -83.9207],
  chattanooga: [35.0456, -85.3097],
  memphis: [35.1495, -90.049],
  asheville: [35.5951, -82.5515],
  raleigh: [35.7796, -78.6382],
  durham: [35.994, -78.8986],
  carrboro: [35.9101, -79.0753],
  "chapel hill": [35.9132, -79.0558],
  charlotte: [35.2271, -80.8431],
  "winston salem": [36.0999, -80.2442],
  greensboro: [36.0726, -79.792],
  wilmington: [34.2104, -77.8868],
  sanford: [35.4799, -79.1803],
  atlanta: [33.749, -84.388],
  athens: [33.9519, -83.3576],
  savannah: [32.0809, -81.0912],
  "charleston sc": [32.7765, -79.9311],
  charleston: [38.3498, -81.6326],
  greenville: [34.8526, -82.394],
  birmingham: [33.5186, -86.8104],
  // Wider Midwest, Northeast, South & West
  appleton: [44.2619, -88.4154],
  milwaukee: [43.0389, -87.9065],
  madison: [43.0731, -89.4012],
  minneapolis: [44.9778, -93.265],
  detroit: [42.3314, -83.0458],
  "st louis": [38.627, -90.1994],
  "kansas city": [39.0997, -94.5786],
  "new york": [40.7128, -74.006],
  brooklyn: [40.6782, -73.9442],
  boston: [42.3601, -71.0589],
  "new orleans": [29.9511, -90.0715],
  austin: [30.2672, -97.7431],
  dallas: [32.7767, -96.797],
  houston: [29.7604, -95.3698],
  denver: [39.7392, -104.9903],
  seattle: [47.6062, -122.3321],
  portland: [45.5152, -122.6784],
  "los angeles": [34.0522, -118.2437],
};

function lookupCityCoords(city?: string | null): readonly [number, number] | null {
  const normalized = normKey(city);
  if (!normalized) return null;
  for (const [key, coords] of Object.entries(CITY_COORDS)) {
    if (normalized.includes(key)) return coords;
  }
  return null;
}

export interface TourDriveLeg {
  fromCity: string;
  toCity: string;
  miles: number;
  driveHours: number;
  driveLabel: string;
  estFuelCost: number;
  isFatigueLeg: boolean;
}

export function estimateTourDriveLeg(
  fromCity?: string | null,
  toCity?: string | null,
  options: { mpg?: number; gasPrice?: number } = {},
): TourDriveLeg | null {
  const a = lookupCityCoords(fromCity);
  const b = lookupCityCoords(toCity);
  if (!a || !b) return null;

  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLon = toRad(b[1] - a[1]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLon / 2) ** 2;
  const straightMiles = 3958.8 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  const roadMiles = Math.round(straightMiles * 1.22);
  const driveHours = round2(roadMiles / 58);
  const wholeHours = Math.floor(driveHours);
  const mins = Math.round((driveHours - wholeHours) * 60);
  const driveLabel = wholeHours > 0 ? `${wholeHours}h ${String(mins).padStart(2, "0")}m` : `${mins}m`;
  const mpg = options.mpg ?? 14; // van + trailer average
  const gasPrice = options.gasPrice ?? 3.6;
  const estFuelCost = Math.round((roadMiles / mpg) * gasPrice);

  return {
    fromCity: fromCity?.trim() || "",
    toCity: toCity?.trim() || "",
    miles: roadMiles,
    driveHours,
    driveLabel,
    estFuelCost,
    isFatigueLeg: driveHours >= 6,
  };
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function nextIsoDay(isoDate: string): string {
  const dt = new Date(`${isoDate}T12:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + 1);
  return dt.toISOString().slice(0, 10).replace(/-/g, "");
}

export function buildTourIcsCalendar(
  gigs: readonly Gig[],
  artistName?: string | null,
): string {
  const artist = artistName?.trim() || "Primal Directive";
  const dated = gigs
    .filter(
      (g) =>
        (g.status === "booked" || g.status === "hold") &&
        /^\d{4}-\d{2}-\d{2}$/.test(g.date),
    )
    .sort((a, b) => a.date.localeCompare(b.date));

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Primal Directive//Band Tour Calendar//EN",
    "CALSCALE:GREGORIAN",
    `X-WR-CALNAME:${escapeIcsText(`${artist} — Tour Calendar`)}`,
  ];

  for (const g of dated) {
    const startCompact = g.date.replace(/-/g, "");
    const endCompact = nextIsoDay(g.date);
    const title = `${g.status === "hold" ? "[HOLD] " : ""}${g.venue || g.name}${g.city ? ` (${g.city})` : ""}`;
    const location = g.venueAddress?.trim() || [g.venue, g.city].filter(Boolean).join(", ");
    const descParts = [
      `Status: ${g.status.toUpperCase()}`,
      g.runLabel ? `Run: ${g.runLabel}` : null,
      g.loadInTime || g.setTime
        ? `Schedule: Load-in ${g.loadInTime || "TBD"} | SC ${g.soundcheckTime || "TBD"} | Doors ${g.doorsTime || "TBD"} | Set ${g.setTime || "TBD"}`
        : null,
      g.productionContact ? `Prod Contact: ${g.productionContact}` : null,
      g.parkingLoadInNotes ? `Parking/Load-in: ${g.parkingLoadInNotes}` : null,
      g.notes ? `Notes: ${g.notes}` : null,
    ].filter(Boolean);

    lines.push(
      "BEGIN:VEVENT",
      `UID:primal-directive-${g.id}@primal-directive.app`,
      `DTSTART;VALUE=DATE:${startCompact}`,
      `DTEND;VALUE=DATE:${endCompact}`,
      `SUMMARY:${escapeIcsText(title)}`,
      ...(location ? [`LOCATION:${escapeIcsText(location)}`] : []),
      ...(descParts.length > 0 ? [`DESCRIPTION:${escapeIcsText(descParts.join("\n"))}`] : []),
      "END:VEVENT",
    );
  }

  lines.push("END:VCALENDAR");
  return `${lines.join("\r\n")}\r\n`;
}

export interface ProjectedCityPoint {
  x: number;
  y: number;
  lat: number;
  lon: number;
}

/** Projects a US touring city into an 800x440 SVG viewport (lat 24.5..49.5, lon -125..-66.5). */
export function projectUsCityPoint(city?: string | null): ProjectedCityPoint | null {
  const coords = lookupCityCoords(city);
  if (!coords) return null;
  const [lat, lon] = coords;
  const minLon = -125;
  const maxLon = -66.5;
  const minLat = 24.5;
  const maxLat = 49.5;
  const x = round2(40 + ((lon - minLon) / (maxLon - minLon)) * 720);
  const y = round2(30 + ((maxLat - lat) / (maxLat - minLat)) * 380);
  return { x, y, lat, lon };
}

function parseTimeOnDate(isoDate: string, timeStr?: string | null): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate) || !timeStr?.trim()) return null;
  const m = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i.exec(timeStr.trim());
  if (!m) return null;
  let hours = Number(m[1]);
  const minutes = Number(m[2] ?? "0");
  const meridiem = m[3]?.toLowerCase();
  if (!Number.isFinite(hours) || !Number.isFinite(minutes) || minutes > 59) return null;
  if (meridiem === "pm" && hours < 12) hours += 12;
  if (meridiem === "am" && hours === 12) hours = 0;
  if (hours > 23) return null;
  const [y, mo, d] = isoDate.split("-").map(Number);
  return new Date(y, mo - 1, d, hours, minutes, 0, 0).getTime();
}

export interface ShowDayHudMilestone {
  key: "loadIn" | "soundcheck" | "doors" | "set" | "curfew";
  label: string;
  timeText: string;
  state: "past" | "next" | "upcoming" | "tbd";
}

export interface ShowDayHudState {
  nextLabel: string | null;
  countdownText: string | null;
  progressPercent: number;
  milestones: ShowDayHudMilestone[];
}

export function computeShowDayHudState(
  gig: Pick<
    Gig,
    "date" | "loadInTime" | "soundcheckTime" | "doorsTime" | "setTime" | "curfewTime"
  >,
  nowMs: number = Date.now(),
): ShowDayHudState {
  const defs: Array<{ key: ShowDayHudMilestone["key"]; label: string; raw?: string }> = [
    { key: "loadIn", label: "Load-in", raw: gig.loadInTime },
    { key: "soundcheck", label: "Soundcheck", raw: gig.soundcheckTime },
    { key: "doors", label: "Doors", raw: gig.doorsTime },
    { key: "set", label: "Set time", raw: gig.setTime },
    { key: "curfew", label: "Curfew", raw: gig.curfewTime },
  ];

  const parsed = defs.map((d) => ({
    ...d,
    ts: parseTimeOnDate(gig.date, d.raw),
  }));

  let nextIdx = -1;
  let pastCount = 0;
  let scheduledCount = 0;
  for (let i = 0; i < parsed.length; i += 1) {
    const ts = parsed[i].ts;
    if (ts === null) continue;
    scheduledCount += 1;
    if (ts <= nowMs) {
      pastCount += 1;
    } else if (nextIdx === -1) {
      nextIdx = i;
    }
  }

  const milestones: ShowDayHudMilestone[] = parsed.map((item, idx) => ({
    key: item.key,
    label: item.label,
    timeText: item.raw?.trim() || "TBD",
    state:
      item.ts === null
        ? "tbd"
        : item.ts <= nowMs
          ? "past"
          : idx === nextIdx
            ? "next"
            : "upcoming",
  }));

  let nextLabel: string | null = null;
  let countdownText: string | null = null;
  if (nextIdx !== -1 && parsed[nextIdx].ts !== null) {
    nextLabel = parsed[nextIdx].label;
    const diffSec = Math.max(0, Math.floor((parsed[nextIdx].ts! - nowMs) / 1000));
    const days = Math.floor(diffSec / 86400);
    const hrs = Math.floor((diffSec % 86400) / 3600);
    const mins = Math.floor((diffSec % 3600) / 60);
    const secs = diffSec % 60;
    countdownText =
      days > 0
        ? `${days}d ${String(hrs).padStart(2, "0")}h ${String(mins).padStart(2, "0")}m`
        : `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  const progressPercent =
    scheduledCount === 0 ? 0 : Math.round((pastCount / scheduledCount) * 100);

  return { nextLabel, countdownText, progressPercent, milestones };
}

export interface CorridorDetourGapScore {
  candidateCity: string;
  directBaselineMiles: number | null;
  routedTotalMiles: number;
  detourMiles: number;
  detourDriveHours: number;
  detourFuelCost: number;
  estNetAfterDetourFuel: number | null;
  hasFatigueLeg: boolean;
  detourEfficiencyScore: number;
  summaryChip: string;
}

/**
 * Deterministic 10-State Detour-Mile Gap Scorer.
 * Computes exact incremental detour miles, fuel burn, fatigue risk, and net yield
 * when inserting `candidateCity` between `prevCity` and `nextCity` (or off a single anchor).
 */
export function scoreCorridorDetourGap(input: {
  candidateCity?: string | null;
  prevCity?: string | null;
  nextCity?: string | null;
  estGrossYield?: number | null;
  roomAndRoadFixedCost?: number | null;
  mpg?: number;
  gasPrice?: number;
}): CorridorDetourGapScore | null {
  const candidate = input.candidateCity?.trim() ?? "";
  if (!candidate || !lookupCityCoords(candidate)) return null;

  const prev = input.prevCity?.trim() ?? "";
  const next = input.nextCity?.trim() ?? "";
  const legIn = prev ? estimateTourDriveLeg(prev, candidate, input) : null;
  const legOut = next ? estimateTourDriveLeg(candidate, next, input) : null;
  if (!legIn && !legOut) return null;

  const direct = prev && next ? estimateTourDriveLeg(prev, next, input) : null;
  const routedTotalMiles = (legIn?.miles ?? 0) + (legOut?.miles ?? 0);
  const directBaselineMiles = direct ? direct.miles : null;
  const detourMiles =
    directBaselineMiles !== null
      ? Math.max(0, routedTotalMiles - directBaselineMiles)
      : routedTotalMiles;

  const mpg = input.mpg ?? 14;
  const gasPrice = input.gasPrice ?? 3.6;
  const detourFuelCost = Math.round((detourMiles / mpg) * gasPrice);
  const detourDriveHours = round2(detourMiles / 58);
  const hasFatigueLeg = Boolean(legIn?.isFatigueLeg || legOut?.isFatigueLeg);

  // Efficiency score: 100 at <= 40 detour miles, scales down smoothly with detour distance & fatigue
  const distancePenalty = Math.min(80, Math.round(detourMiles * 0.22));
  const fatiguePenalty = hasFatigueLeg ? 14 : 0;
  const detourEfficiencyScore = Math.max(5, Math.min(100, 100 - distancePenalty - fatiguePenalty));

  const hasGross = typeof input.estGrossYield === "number" && input.estGrossYield > 0;
  const fixedCost =
    typeof input.roomAndRoadFixedCost === "number" && input.roomAndRoadFixedCost > 0
      ? input.roomAndRoadFixedCost
      : 0;
  const estNetAfterDetourFuel = hasGross
    ? round2(input.estGrossYield! - detourFuelCost - fixedCost)
    : null;

  const prefix = directBaselineMiles !== null ? `+${detourMiles} detour mi` : `${detourMiles} mi leg`;
  const netPart =
    estNetAfterDetourFuel !== null
      ? ` · Net ${estNetAfterDetourFuel >= 0 ? "+" : "-"}$${Math.abs(Math.round(estNetAfterDetourFuel))}`
      : "";
  const summaryChip = `${prefix} (-$${detourFuelCost} fuel)${netPart}`;

  return {
    candidateCity: candidate,
    directBaselineMiles,
    routedTotalMiles,
    detourMiles,
    detourDriveHours,
    detourFuelCost,
    estNetAfterDetourFuel,
    hasFatigueLeg,
    detourEfficiencyScore,
    summaryChip,
  };
}
