export const SIGNAL_PRIORITIES = ["high", "medium", "low"] as const;
export type SignalPriorityTier = (typeof SIGNAL_PRIORITIES)[number];

export const SIGNAL_URGENCIES = ["urgent", "high", "normal", "low"] as const;
export type SignalUrgency = (typeof SIGNAL_URGENCIES)[number];

export const SIGNAL_SORTS = ["score", "newest", "gap"] as const;
export type SignalSortMode = (typeof SIGNAL_SORTS)[number];

export const SIGNAL_BILL_ROLES = ["support", "co_bill", "headliner", "festival", "session"] as const;
export type SignalBillRole = (typeof SIGNAL_BILL_ROLES)[number];

export const SIGNAL_DEAL_TYPES = ["guarantee", "door_split", "versus", "promo_showcase"] as const;
export type SignalDealType = (typeof SIGNAL_DEAL_TYPES)[number];

export const SIGNAL_BOOKING_STAGES = [
  "lead",
  "hold_requested",
  "hold_confirmed",
  "advance_in_progress",
  "booked",
  "passed",
] as const;
export type SignalBookingStage = (typeof SIGNAL_BOOKING_STAGES)[number];

export interface SignalScoringInput {
  signalType: string;
  summary?: string | null;
  sourceUrl?: string | null;
  payload?: Record<string, unknown> | null;
  fitScore?: number | null;
  priorityTier?: SignalPriorityTier | null;
  urgency?: SignalUrgency | null;
  recommendedAction?: string | null;
  corridor?: string | null;
  billRole?: SignalBillRole | null;
  targetWindow?: string | null;
  dealType?: SignalDealType | null;
}

export interface NormalizedSignalScoring {
  fitScore: number;
  priorityTier: SignalPriorityTier;
  urgency: SignalUrgency;
  recommendedAction: string | null;
}

const HIGH_VALUE_BAND_TYPES = new Set([
  "booking_offer",
  "tour_support",
  "festival_slot",
  "opener_slot",
  "headliner_slot",
  "contract",
  "settlement",
  "urgent_reply",
  "venue_reply",
]);

const BAND_LEAD_TYPES = new Set([
  "venue_lead",
  "booking_lead",
  "festival_open",
  "tour_routing",
  "support_slot",
  "promoter_lead",
  "band_opportunity",
  "studio_session",
  "merch_partner",
]);

const MUSIC_INTEL_TYPES = new Set([
  "market_intel",
  "press_lead",
  "playlist_lead",
  "handoff",
  "alert",
]);

const LOW_SIGNAL_TYPES = new Set(["smoke_test", "heartbeat", "ping", "noise"]);

const RICH_BAND_PAYLOAD_KEYS = new Set([
  "venue",
  "city",
  "capacity",
  "genres",
  "bookingEmail",
  "email",
  "contact",
  "promoter",
  "billType",
  "guarantee",
  "fee",
  "deadline",
  "date",
  "targetWindow",
  "routingFit",
  "corridor",
]);

export function clampFitScore(value: number): number {
  if (!Number.isFinite(value)) return 50;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function normalizeUrgency(value?: string | null): SignalUrgency {
  if (value === "urgent" || value === "high" || value === "normal" || value === "low") {
    return value;
  }
  return "normal";
}

export function derivePriorityTier(fitScore: number, urgency: SignalUrgency): SignalPriorityTier {
  if (fitScore >= 75 || urgency === "urgent") return "high";
  if (fitScore >= 45) return "medium";
  return "low";
}

function defaultBandRecommendedAction(input: SignalScoringInput): string | null {
  const type = input.signalType.trim().toLowerCase();
  if (LOW_SIGNAL_TYPES.has(type)) return null;
  if (input.billRole === "festival" || type === "festival_slot" || type === "festival_open") {
    return "Convert to Lead, verify submission deadline, and send EPK + live video clip.";
  }
  if (input.billRole === "support" || type === "tour_support" || type === "opener_slot") {
    return "Convert to Lead, check corridor routing dates, and request a support hold.";
  }
  if (HIGH_VALUE_BAND_TYPES.has(type)) {
    return "Convert to Lead, confirm hold dates, and reply with EPK + guarantee terms.";
  }
  if (BAND_LEAD_TYPES.has(type)) {
    return "Convert to Lead and pitch EPK, live video link, and regional draw history.";
  }
  return null;
}

export function buildBookingOutreachDraft(input: {
  venue: string;
  city?: string | null;
  corridor?: string | null;
  billRole?: SignalBillRole | null;
  targetWindow?: string | null;
  dealType?: SignalDealType | null;
  recommendedAction?: string | null;
}): string {
  const venue = input.venue.trim() || "your room";
  const cityPart = input.city?.trim() ? ` in ${input.city.trim()}` : "";
  const roleLabel =
    input.billRole === "support"
      ? "a direct support slot"
      : input.billRole === "co_bill"
        ? "a co-bill"
        : input.billRole === "headliner"
          ? "a regional headlining date"
          : input.billRole === "festival"
            ? "an artist showcase/festival slot"
            : input.billRole === "session"
              ? "a live session"
              : "an upcoming live bill";
  const windowPart = input.targetWindow?.trim() ? ` around ${input.targetWindow.trim()}` : "";
  const corridorPart = input.corridor?.trim()
    ? ` We are routing through the ${input.corridor.trim()} corridor and would love to lock a hold.`
    : "";
  const dealPart =
    input.dealType === "guarantee"
      ? " Happy to discuss guarantee terms."
      : input.dealType === "door_split"
        ? " Open to a fair door split and local cross-promotion."
        : input.dealType === "versus"
          ? " Open to a guarantee-versus-door structure."
          : "";
  const angle = input.recommendedAction?.trim()
    ? `\n\nNotes: ${input.recommendedAction.trim()}`
    : "";

  return (
    `Hi ${venue} booking team,\n\n` +
    `We are reaching out about ${roleLabel} at ${venue}${cityPart}${windowPart}.${corridorPart}${dealPart} ` +
    `We can share our EPK, live set video, stage plot, and recent regional draw numbers right away—please let us know what dates are open for a hold.` +
    angle
  );
}

export interface ShowAdvanceInput {
  name?: string | null;
  venue?: string | null;
  city?: string | null;
  date?: string | null;
  runLabel?: string | null;
  billRole?: SignalBillRole | null;
  dealType?: SignalDealType | null;
  epkReady?: boolean;
  techPlotReady?: boolean;
  loadInTime?: string | null;
  soundcheckTime?: string | null;
  doorsTime?: string | null;
  setTime?: string | null;
  curfewTime?: string | null;
  venueAddress?: string | null;
  parkingLoadInNotes?: string | null;
  productionContact?: string | null;
  backlineWifiNotes?: string | null;
  guestListHospitality?: string | null;
  outreachContact?: string | null;
}

export function buildVenueAdvanceEmail(
  gig: ShowAdvanceInput,
  artistName?: string | null,
): string {
  const artist = artistName?.trim() || "Our band";
  const venue = gig.venue?.trim() || gig.name?.trim() || "Venue";
  const cityPart = gig.city?.trim() ? ` (${gig.city.trim()})` : "";
  const dateLabel = gig.date?.trim() || "our upcoming date";
  const contactGreeting = gig.productionContact?.trim() || gig.outreachContact?.trim() || `${venue} production team`;

  const scheduleLines = [
    `- Load-in: ${gig.loadInTime?.trim() || "TBD — please confirm"}`,
    `- Soundcheck: ${gig.soundcheckTime?.trim() || "TBD — please confirm"}`,
    `- Doors: ${gig.doorsTime?.trim() || "TBD — please confirm"}`,
    `- Set time: ${gig.setTime?.trim() || "TBD — please confirm"}`,
    `- Curfew / load-out: ${gig.curfewTime?.trim() || "TBD — please confirm"}`,
  ].join("\n");

  const techNote = gig.techPlotReady
    ? "Our stage plot and input list are finalized and ready to attach."
    : "We will send our updated stage plot and input list shortly.";
  const backlineLine = gig.backlineWifiNotes?.trim()
    ? `Backline / tech notes: ${gig.backlineWifiNotes.trim()}`
    : "Backline / tech notes: Please let us know what house backline is shared vs. what we should bring.";
  const parkingLine = gig.parkingLoadInNotes?.trim()
    ? `Parking / load-in: ${gig.parkingLoadInNotes.trim()}`
    : "Parking / load-in: Please share best load-in entrance and van/trailer parking instructions.";
  const hospitalityLine = gig.guestListHospitality?.trim()
    ? `Guest list & hospitality: ${gig.guestListHospitality.trim()}`
    : "Guest list & hospitality: Please confirm guest list cap/cutoff and green room or buyout details.";

  return (
    `Subject: Show Advance — ${artist} at ${venue} (${dateLabel})\n\n` +
    `Hi ${contactGreeting},\n\n` +
    `Advancing our upcoming show for ${artist} at ${venue}${cityPart} on ${dateLabel}. ` +
    `Please confirm or update the run-of-show and logistics below:\n\n` +
    `Run of Show:\n${scheduleLines}\n\n` +
    `Production & Logistics:\n` +
    `- ${techNote}\n` +
    `- ${backlineLine}\n` +
    `- ${parkingLine}\n` +
    `- ${hospitalityLine}\n\n` +
    `Please also confirm day-of-show settlement contact and merch table setup. Thanks so much—looking forward to a great night!\n\n` +
    `Best,\n${artist}`
  );
}

export function buildBandCallSheetText(gig: ShowAdvanceInput): string {
  const venue = gig.venue?.trim() || gig.name?.trim() || "Venue TBD";
  const city = gig.city?.trim() ? ` · ${gig.city.trim()}` : "";
  const date = gig.date?.trim() || "Date TBD";
  const runPart = gig.runLabel?.trim() ? ` [${gig.runLabel.trim()}]` : "";

  const lines = [
    `DAY SHEET: ${venue}${city} — ${date}${runPart}`,
    `Address: ${gig.venueAddress?.trim() || "TBD"}`,
    `Schedule: Load-in ${gig.loadInTime?.trim() || "TBD"} | SC ${gig.soundcheckTime?.trim() || "TBD"} | Doors ${gig.doorsTime?.trim() || "TBD"} | Set ${gig.setTime?.trim() || "TBD"}${gig.curfewTime?.trim() ? ` | Curfew ${gig.curfewTime.trim()}` : ""}`,
    `Parking / Load-in: ${gig.parkingLoadInNotes?.trim() || "Check with venue PM"}`,
    `Prod Contact: ${gig.productionContact?.trim() || gig.outreachContact?.trim() || "TBD"}`,
  ];

  if (gig.backlineWifiNotes?.trim()) {
    lines.push(`Backline / Wi-Fi: ${gig.backlineWifiNotes.trim()}`);
  }
  if (gig.guestListHospitality?.trim()) {
    lines.push(`Guests / Hosp: ${gig.guestListHospitality.trim()}`);
  }

  return lines.join("\n");
}

export function computeSignalScore(input: SignalScoringInput): number {
  if (typeof input.fitScore === "number" && Number.isFinite(input.fitScore)) {
    return clampFitScore(input.fitScore);
  }

  let score = 45;
  const type = input.signalType.trim().toLowerCase();
  if (HIGH_VALUE_BAND_TYPES.has(type)) score += 26;
  else if (BAND_LEAD_TYPES.has(type)) score += 20;
  else if (MUSIC_INTEL_TYPES.has(type)) score += 10;
  else if (LOW_SIGNAL_TYPES.has(type)) score -= 25;

  const urgency = normalizeUrgency(input.urgency);
  if (urgency === "urgent") score += 20;
  else if (urgency === "high") score += 12;
  else if (urgency === "low") score -= 10;

  if (input.corridor && input.corridor.trim().length > 0) score += 6;
  if (input.billRole === "support" || input.billRole === "festival" || input.billRole === "headliner") {
    score += 6;
  } else if (input.billRole === "co_bill" || input.billRole === "session") {
    score += 4;
  }
  if (input.targetWindow && input.targetWindow.trim().length > 0) score += 4;

  if (input.sourceUrl && input.sourceUrl.trim().length > 0) score += 10;
  if (input.summary && input.summary.trim().length >= 24) score += 5;
  if (input.recommendedAction && input.recommendedAction.trim().length > 0) score += 5;

  const payload = input.payload && typeof input.payload === "object" ? input.payload : null;
  if (payload) {
    const richMatches = Object.keys(payload).filter((key) => RICH_BAND_PAYLOAD_KEYS.has(key)).length;
    if (richMatches >= 3) score += 12;
    else if (richMatches >= 2) score += 9;
    else if (richMatches === 1) score += 5;
  }

  return clampFitScore(score);
}

export function normalizeSignalScoring(input: SignalScoringInput): NormalizedSignalScoring {
  const urgency = normalizeUrgency(input.urgency);
  const fitScore = computeSignalScore(input);
  const priorityTier =
    input.priorityTier === "high" ||
    input.priorityTier === "medium" ||
    input.priorityTier === "low"
      ? input.priorityTier
      : derivePriorityTier(fitScore, urgency);
  const recommendedAction =
    input.recommendedAction?.trim() || defaultBandRecommendedAction(input);
  return { fitScore, priorityTier, urgency, recommendedAction };
}

export interface PreShowYieldInput {
  guaranteeOrSplitEst: number;
  estAttendance: number;
  merchPerHeadEst: number;
  roadAndRoomCostEst: number;
}

export interface PreShowYieldEstimate {
  payoutEst: number;
  estAttendance: number;
  merchPerHeadEst: number;
  merchGrossEst: number;
  totalGrossEst: number;
  roadAndRoomCostEst: number;
  netYieldEst: number;
  breakEvenAttendance: number | null;
  breakEvenMerchPerHead: number | null;
}

export function computePreShowYield(input: PreShowYieldInput): PreShowYieldEstimate {
  const payoutEst = Math.max(0, Number.isFinite(input.guaranteeOrSplitEst) ? input.guaranteeOrSplitEst : 0);
  const estAttendance = Math.max(0, Math.round(Number.isFinite(input.estAttendance) ? input.estAttendance : 0));
  const merchPerHeadEst = Math.max(0, Number.isFinite(input.merchPerHeadEst) ? input.merchPerHeadEst : 0);
  const roadAndRoomCostEst = Math.max(
    0,
    Number.isFinite(input.roadAndRoomCostEst) ? input.roadAndRoomCostEst : 0,
  );
  const merchGrossEst = Math.round(estAttendance * merchPerHeadEst * 100) / 100;
  const totalGrossEst = Math.round((payoutEst + merchGrossEst) * 100) / 100;
  const netYieldEst = Math.round((totalGrossEst - roadAndRoomCostEst) * 100) / 100;
  const shortfall = Math.max(0, roadAndRoomCostEst - payoutEst);
  const breakEvenAttendance =
    shortfall === 0 ? 0 : merchPerHeadEst > 0 ? Math.ceil(shortfall / merchPerHeadEst) : null;
  const breakEvenMerchPerHead =
    shortfall === 0
      ? 0
      : estAttendance > 0
        ? Math.round((shortfall / estAttendance) * 100) / 100
        : null;

  return {
    payoutEst,
    estAttendance,
    merchPerHeadEst,
    merchGrossEst,
    totalGrossEst,
    roadAndRoomCostEst,
    netYieldEst,
    breakEvenAttendance,
    breakEvenMerchPerHead,
  };
}

export interface PostShowSettlementInput extends PreShowYieldInput {
  actualPayout?: number | null;
  actualAttendance?: number | null;
  actualMerchGross?: number | null;
  actualRoadAndRoomCost?: number | null;
  settledAt?: string | null;
}

export interface PostShowSettlementSummary {
  hasActuals: boolean;
  forecast: PreShowYieldEstimate;
  actualPayout: number;
  actualAttendance: number;
  actualMerchGross: number;
  actualRoadAndRoomCost: number;
  actualGross: number;
  actualNetYield: number;
  actualMerchPerHead: number | null;
  netYieldVariance: number | null;
  grossVariance: number | null;
}

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

export function computePostShowSettlement(input: PostShowSettlementInput): PostShowSettlementSummary {
  const forecast = computePreShowYield(input);
  const rawPayout = typeof input.actualPayout === "number" && Number.isFinite(input.actualPayout) ? input.actualPayout : null;
  const rawAttendance =
    typeof input.actualAttendance === "number" && Number.isFinite(input.actualAttendance)
      ? input.actualAttendance
      : null;
  const rawMerch =
    typeof input.actualMerchGross === "number" && Number.isFinite(input.actualMerchGross)
      ? input.actualMerchGross
      : null;
  const rawCost =
    typeof input.actualRoadAndRoomCost === "number" && Number.isFinite(input.actualRoadAndRoomCost)
      ? input.actualRoadAndRoomCost
      : null;

  const hasActuals = Boolean(
    (rawPayout !== null && rawPayout > 0) ||
      (rawAttendance !== null && rawAttendance > 0) ||
      (rawMerch !== null && rawMerch > 0) ||
      (rawCost !== null && rawCost > 0) ||
      Boolean(input.settledAt?.trim()),
  );

  const actualPayout = Math.max(0, rawPayout ?? 0);
  const actualAttendance = Math.max(0, Math.round(rawAttendance ?? 0));
  const actualMerchGross = Math.max(0, rawMerch ?? 0);
  const actualRoadAndRoomCost = Math.max(0, rawCost ?? 0);
  const actualGross = roundCurrency(actualPayout + actualMerchGross);
  const actualNetYield = roundCurrency(actualGross - actualRoadAndRoomCost);
  const actualMerchPerHead =
    actualAttendance > 0 ? roundCurrency(actualMerchGross / actualAttendance) : null;
  const netYieldVariance = hasActuals ? roundCurrency(actualNetYield - forecast.netYieldEst) : null;
  const grossVariance = hasActuals ? roundCurrency(actualGross - forecast.totalGrossEst) : null;

  return {
    hasActuals,
    forecast,
    actualPayout,
    actualAttendance,
    actualMerchGross,
    actualRoadAndRoomCost,
    actualGross,
    actualNetYield,
    actualMerchPerHead,
    netYieldVariance,
    grossVariance,
  };
}

export interface RunRollupGigInput {
  id: string;
  status: string;
  fee: number;
  runLabel?: string | null;
  corridor?: string | null;
  guaranteeOrSplitEst?: number | null;
  estAttendance?: number | null;
  merchPerHeadEst?: number | null;
  roadAndRoomCostEst?: number | null;
  actualPayout?: number | null;
  actualAttendance?: number | null;
  actualMerchGross?: number | null;
  actualRoadAndRoomCost?: number | null;
  settledAt?: string | null;
}

export interface MultiDateRunRollup {
  availableRuns: string[];
  selectedRun: string;
  showCount: number;
  settledCount: number;
  forecastPayout: number;
  forecastMerchGross: number;
  forecastGross: number;
  forecastRoadAndRoom: number;
  forecastNetYield: number;
  settledActualNetYield: number;
  settledForecastNetYield: number;
  settledVariance: number | null;
  clearsBreakEven: boolean;
  tightStopsCount: number;
}

export function getGigRunGroup(gig: Pick<RunRollupGigInput, "runLabel" | "corridor">): string {
  return gig.runLabel?.trim() || gig.corridor?.trim() || "";
}

export function computeMultiDateRunRollup(
  gigs: readonly RunRollupGigInput[],
  selectedRun = "all",
): MultiDateRunRollup {
  const runSet = new Set<string>();
  for (const g of gigs) {
    const group = getGigRunGroup(g);
    if (group) runSet.add(group);
  }
  const availableRuns = [...runSet].sort((a, b) => a.localeCompare(b));
  const activeRun = selectedRun !== "all" && runSet.has(selectedRun) ? selectedRun : "all";
  const scoped = activeRun === "all" ? gigs : gigs.filter((g) => getGigRunGroup(g) === activeRun);

  let settledCount = 0;
  let forecastPayout = 0;
  let forecastMerchGross = 0;
  let forecastGross = 0;
  let forecastRoadAndRoom = 0;
  let forecastNetYield = 0;
  let settledActualNetYield = 0;
  let settledForecastNetYield = 0;
  let tightStopsCount = 0;

  for (const g of scoped) {
    const payout =
      typeof g.guaranteeOrSplitEst === "number" && Number.isFinite(g.guaranteeOrSplitEst)
        ? g.guaranteeOrSplitEst
        : Math.max(0, Number.isFinite(g.fee) ? g.fee : 0);
    const settlement = computePostShowSettlement({
      guaranteeOrSplitEst: payout,
      estAttendance: g.estAttendance ?? 0,
      merchPerHeadEst: g.merchPerHeadEst ?? 0,
      roadAndRoomCostEst: g.roadAndRoomCostEst ?? 0,
      actualPayout: g.actualPayout,
      actualAttendance: g.actualAttendance,
      actualMerchGross: g.actualMerchGross,
      actualRoadAndRoomCost: g.actualRoadAndRoomCost,
      settledAt: g.settledAt,
    });

    forecastPayout += settlement.forecast.payoutEst;
    forecastMerchGross += settlement.forecast.merchGrossEst;
    forecastGross += settlement.forecast.totalGrossEst;
    forecastRoadAndRoom += settlement.forecast.roadAndRoomCostEst;
    forecastNetYield += settlement.forecast.netYieldEst;
    if (settlement.forecast.netYieldEst < 0) tightStopsCount += 1;

    if (settlement.hasActuals) {
      settledCount += 1;
      settledActualNetYield += settlement.actualNetYield;
      settledForecastNetYield += settlement.forecast.netYieldEst;
    }
  }

  const roundedForecastNet = roundCurrency(forecastNetYield);
  const roundedSettledActual = roundCurrency(settledActualNetYield);
  const roundedSettledForecast = roundCurrency(settledForecastNetYield);

  return {
    availableRuns,
    selectedRun: activeRun,
    showCount: scoped.length,
    settledCount,
    forecastPayout: roundCurrency(forecastPayout),
    forecastMerchGross: roundCurrency(forecastMerchGross),
    forecastGross: roundCurrency(forecastGross),
    forecastRoadAndRoom: roundCurrency(forecastRoadAndRoom),
    forecastNetYield: roundedForecastNet,
    settledActualNetYield: roundedSettledActual,
    settledForecastNetYield: roundedSettledForecast,
    settledVariance: settledCount > 0 ? roundCurrency(roundedSettledActual - roundedSettledForecast) : null,
    clearsBreakEven: roundedForecastNet >= 0,
    tightStopsCount,
  };
}

export interface RoutingAnchorWindow {
  prevCity?: string;
  prevDate?: string;
  nextCity?: string;
  nextDate?: string;
}

export interface RoutingGapAssessment {
  gapFitScore: number | null;
  gapLabel: "Strong gap fit" | "Possible bridge" | "Off-corridor" | null;
  gapReason: string | null;
}

const REGION_ALIASES: Record<string, readonly string[]> = {
  wv: ["wv", "west virginia", "morgantown", "charleston", "huntington", "thomas", "wheeling", "shepherdstown", "appalachia", "appalachian", "i-79", "i-64", "i-77"],
  pa: ["pa", "pennsylvania", "pittsburgh", "philadelphia", "harrisburg", "i-79", "i-76", "i-70", "mid-atlantic"],
  oh: ["oh", "ohio", "cincinnati", "columbus", "cleveland", "akron", "dayton", "i-70", "i-71", "i-75", "i-77", "ohio river", "midwest"],
  ky: ["ky", "kentucky", "louisville", "lexington", "covington", "newport", "i-64", "i-65", "i-71", "i-75", "ohio river", "midwest"],
  va: ["va", "virginia", "richmond", "charlottesville", "roanoke", "virginia beach", "norfolk", "i-64", "i-81", "i-95", "mid-atlantic"],
  dc: ["dc", "washington", "dmv", "baltimore", "i-95", "i-270", "mid-atlantic"],
  tn: ["tn", "tennessee", "nashville", "knoxville", "chattanooga", "memphis", "i-40", "i-75", "i-65", "southeast"],
  nc: ["nc", "north carolina", "asheville", "raleigh", "durham", "carrboro", "chapel hill", "charlotte", "sanford", "carolinas", "piedmont", "i-40", "i-77", "i-85", "southeast"],
  in: ["in", "indiana", "indianapolis", "indy", "bloomington", "fort wayne", "i-65", "i-70", "midwest"],
  il: ["il", "illinois", "chicago", "champaign", "great lakes", "i-65", "i-90", "midwest"],
  ga: ["ga", "georgia", "atlanta", "athens", "savannah", "i-75", "southeast"],
  sc: ["sc", "south carolina", "charleston sc", "greenville", "carolinas", "southeast"],
  wi: ["wi", "wisconsin", "appleton", "milwaukee", "madison", "upper midwest", "midwest"],
};

export interface TouringCorridorPreset {
  id: string;
  label: string;
  region: "Appalachia / Mid-Atlantic" | "Southeast" | "Midwest";
  prevCity: string;
  prevDate: string;
  nextCity: string;
  nextDate: string;
}

export const TOURING_CORRIDOR_PRESETS: readonly TouringCorridorPreset[] = [
  {
    id: "ap-i79-morg-col",
    label: "I-79/I-70 · Morgantown → Columbus",
    region: "Appalachia / Mid-Atlantic",
    prevCity: "Morgantown, WV",
    prevDate: "2027-03-19",
    nextCity: "Columbus, OH",
    nextDate: "2027-03-22",
  },
  {
    id: "se-i40-nash-avl",
    label: "I-40 · Nashville → Asheville",
    region: "Southeast",
    prevCity: "Nashville, TN",
    prevDate: "2027-04-02",
    nextCity: "Asheville, NC",
    nextDate: "2027-04-05",
  },
  {
    id: "se-i75-nash-atl",
    label: "I-75 · Nashville → Atlanta",
    region: "Southeast",
    prevCity: "Nashville, TN",
    prevDate: "2027-04-16",
    nextCity: "Atlanta, GA",
    nextDate: "2027-04-19",
  },
  {
    id: "mw-i65-nash-chi",
    label: "I-65 · Nashville → Chicago",
    region: "Midwest",
    prevCity: "Nashville, TN",
    prevDate: "2027-05-07",
    nextCity: "Chicago, IL",
    nextDate: "2027-05-11",
  },
  {
    id: "mw-loop-lou-app",
    label: "Midwest · Louisville → Appleton",
    region: "Midwest",
    prevCity: "Louisville, KY",
    prevDate: "2027-08-05",
    nextCity: "Appleton, WI",
    nextDate: "2027-08-09",
  },
] as const;

export interface SignalsFilterState<TStatus extends string = string> {
  statusFilter: "all" | "triage" | TStatus;
  priorityFilter: "all" | SignalPriorityTier;
  sortMode: SignalSortMode;
  searchQuery: string;
  prevCity: string;
  prevDate: string;
  nextCity: string;
  nextDate: string;
  activePresetId: string | null;
}

export function createDefaultSignalsFilterState<TStatus extends string = string>(): SignalsFilterState<TStatus> {
  return {
    statusFilter: "all",
    priorityFilter: "all",
    sortMode: "score",
    searchQuery: "",
    prevCity: "",
    prevDate: "",
    nextCity: "",
    nextDate: "",
    activePresetId: null,
  };
}

export function applyCorridorPreset<TStatus extends string = string>(
  preset: Pick<TouringCorridorPreset, "id" | "prevCity" | "prevDate" | "nextCity" | "nextDate">,
): SignalsFilterState<TStatus> {
  return {
    statusFilter: "all",
    priorityFilter: "all",
    sortMode: "gap",
    searchQuery: "",
    prevCity: preset.prevCity,
    prevDate: preset.prevDate,
    nextCity: preset.nextCity,
    nextDate: preset.nextDate,
    activePresetId: preset.id,
  };
}

export function clearAnchorsFromFilterState<TStatus extends string = string>(
  state: SignalsFilterState<TStatus>,
): SignalsFilterState<TStatus> {
  return {
    ...state,
    prevCity: "",
    prevDate: "",
    nextCity: "",
    nextDate: "",
    activePresetId: null,
    sortMode: state.sortMode === "gap" ? "score" : state.sortMode,
  };
}

export interface DetectedTourGap {
  id: string;
  label: string;
  prevCity: string;
  prevDate: string;
  nextCity: string;
  nextDate: string;
}

export function deriveOpenTourGapFromGigs(
  gigs: ReadonlyArray<{
    status: string;
    date: string;
    city?: string | null;
    venue?: string | null;
    name?: string | null;
  }>,
  todayIso: string,
): DetectedTourGap | null {
  const upcoming = gigs
    .filter(
      (g) =>
        (g.status === "booked" || g.status === "hold") &&
        /^\d{4}-\d{2}-\d{2}$/.test(g.date) &&
        g.date >= todayIso,
    )
    .sort((a, b) => a.date.localeCompare(b.date));

  if (upcoming.length === 0) return null;

  const stopName = (g: (typeof upcoming)[number]) =>
    g.city?.trim() || g.venue?.trim() || g.name?.trim() || "Booked stop";

  for (let i = 0; i < upcoming.length - 1; i += 1) {
    const a = upcoming[i];
    const b = upcoming[i + 1];
    const diffDays = Math.round((Date.parse(b.date) - Date.parse(a.date)) / 86_400_000);
    if (diffDays >= 2) {
      const prevCity = stopName(a);
      const nextCity = stopName(b);
      return {
        id: `booked-gap:${a.date}:${b.date}`,
        label: `My gap: ${prevCity} → ${nextCity}`,
        prevCity,
        prevDate: a.date,
        nextCity,
        nextDate: b.date,
      };
    }
  }

  const first = upcoming[0];
  const prevCity = stopName(first);
  return {
    id: `booked-anchor:${first.date}`,
    label: `After ${prevCity} (${first.date})`,
    prevCity,
    prevDate: first.date,
    nextCity: "",
    nextDate: "",
  };
}

function tokenizeCity(value?: string): string[] {
  if (!value) return [];
  return value
    .toLowerCase()
    .split(/[^a-z0-9-]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
}

function seasonForMonth(monthIndex: number): string {
  if (monthIndex >= 2 && monthIndex <= 4) return "spring";
  if (monthIndex >= 5 && monthIndex <= 7) return "summer";
  if (monthIndex >= 8 && monthIndex <= 10) return "fall";
  return "winter";
}

export function computeRoutingGapFit(
  signal: {
    title: string;
    summary?: string | null;
    corridor?: string | null;
    targetWindow?: string | null;
    payloadJson?: string | null;
  },
  anchors?: RoutingAnchorWindow | null,
): RoutingGapAssessment {
  const prevCity = anchors?.prevCity?.trim() ?? "";
  const nextCity = anchors?.nextCity?.trim() ?? "";
  const prevDate = anchors?.prevDate?.trim() ?? "";
  const nextDate = anchors?.nextDate?.trim() ?? "";

  if (!prevCity && !nextCity && !prevDate && !nextDate) {
    return { gapFitScore: null, gapLabel: null, gapReason: null };
  }

  const haystack = [
    signal.corridor ?? "",
    signal.title,
    signal.summary ?? "",
    signal.targetWindow ?? "",
    signal.payloadJson ?? "",
  ]
    .join(" ")
    .toLowerCase();

  let score = 20;
  const reasons: string[] = [];

  // 1. Corridor / city proximity scoring (up to +50)
  const anchorTokens = [...tokenizeCity(prevCity), ...tokenizeCity(nextCity)];
  if (anchorTokens.length > 0) {
    const directHits = anchorTokens.filter((token) => haystack.includes(token));
    if (directHits.length >= 2) {
      score += 50;
      reasons.push(`Direct corridor match (${directHits.slice(0, 2).join(" / ")})`);
    } else if (directHits.length === 1) {
      score += 38;
      reasons.push(`Matches anchor market (${directHits[0]})`);
    } else {
      const regionMatched = Object.values(REGION_ALIASES).some(
        (aliases) =>
          anchorTokens.some((token) => aliases.includes(token)) &&
          aliases.some((alias) => haystack.includes(alias)),
      );
      if (regionMatched) {
        score += 28;
        reasons.push("Same regional touring corridor");
      } else {
        reasons.push("Different market corridor");
      }
    }
  } else if (signal.corridor) {
    score += 20;
    reasons.push(`Corridor: ${signal.corridor}`);
  }

  // 2. Date / target window alignment (up to +30)
  const startMs = prevDate ? Date.parse(prevDate) : Number.NaN;
  const endMs = nextDate ? Date.parse(nextDate) : Number.NaN;
  if (Number.isFinite(startMs) || Number.isFinite(endMs)) {
    const windowText = (signal.targetWindow ?? "").toLowerCase();
    const isoMatch = /\b(20\d{2}-\d{2}-\d{2})\b/.exec(haystack);
    if (isoMatch) {
      const sigMs = Date.parse(isoMatch[1]);
      const lo = Number.isFinite(startMs) ? startMs : sigMs;
      const hi = Number.isFinite(endMs) ? endMs : sigMs;
      if (sigMs >= Math.min(lo, hi) && sigMs <= Math.max(lo, hi)) {
        score += 30;
        reasons.push(`Date ${isoMatch[1]} sits inside anchor gap`);
      } else {
        score -= 10;
        reasons.push(`Date ${isoMatch[1]} falls outside anchor window`);
      }
    } else if (windowText) {
      const refDate = new Date(Number.isFinite(startMs) ? startMs : endMs);
      const year = String(refDate.getUTCFullYear());
      const season = seasonForMonth(refDate.getUTCMonth());
      const quarter = `q${Math.floor(refDate.getUTCMonth() / 3) + 1}`;
      const rolling = /week|rolling|open|weekend/.test(windowText);
      if (windowText.includes(season) || windowText.includes(quarter) || windowText.includes(year)) {
        score += 25;
        reasons.push(`Window aligns (${signal.targetWindow})`);
      } else if (rolling) {
        score += 18;
        reasons.push(`Flexible booking window (${signal.targetWindow})`);
      } else {
        score += 8;
        reasons.push(`Check window (${signal.targetWindow})`);
      }
    } else {
      score += 12;
      reasons.push("Open date window");
    }
  }

  const gapFitScore = clampFitScore(score);
  const gapLabel =
    gapFitScore >= 70
      ? "Strong gap fit"
      : gapFitScore >= 45
        ? "Possible bridge"
        : "Off-corridor";
  return {
    gapFitScore,
    gapLabel,
    gapReason: reasons.join(" · ") || null,
  };
}

export interface SortableSignal {
  status: string;
  fitScore: number;
  priorityTier: SignalPriorityTier;
  receivedAt: string;
  gapFitScore?: number | null;
  title?: string;
  summary?: string | null;
  corridor?: string | null;
  targetWindow?: string | null;
  payloadJson?: string | null;
}

export function filterAndSortSignals<T extends SortableSignal>(
  signals: readonly T[],
  options: {
    statusFilter: string;
    priorityFilter: "all" | SignalPriorityTier;
    sortMode: SignalSortMode;
    searchQuery?: string;
  },
): T[] {
  const q = options.searchQuery?.trim().toLowerCase() ?? "";
  const filtered = signals.filter((signal) => {
    if (options.statusFilter === "triage") {
      if (signal.status !== "new" && signal.status !== "approved") return false;
    } else if (options.statusFilter !== "all" && signal.status !== options.statusFilter) {
      return false;
    }
    if (options.priorityFilter !== "all" && signal.priorityTier !== options.priorityFilter) {
      return false;
    }
    if (q) {
      const hay = [
        signal.title ?? "",
        signal.summary ?? "",
        signal.corridor ?? "",
        signal.targetWindow ?? "",
        signal.payloadJson ?? "",
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return [...filtered].sort((a, b) => {
    if (options.sortMode === "gap") {
      const ga = a.gapFitScore ?? -1;
      const gb = b.gapFitScore ?? -1;
      if (gb !== ga) return gb - ga;
      if (b.fitScore !== a.fitScore) return b.fitScore - a.fitScore;
    } else if (options.sortMode === "score") {
      if (b.fitScore !== a.fitScore) return b.fitScore - a.fitScore;
    }
    return Date.parse(b.receivedAt) - Date.parse(a.receivedAt);
  });
}
