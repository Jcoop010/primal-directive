import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import {
  buildTourIcsCalendar,
  buildVenueMemory,
  computeBandSettlementSplits,
  computeShowDayHudState,
  estimateTourDriveLeg,
  projectUsCityPoint,
  scoreCorridorDetourGap,
} from "./tour-intelligence.ts";
import type { Gig } from "./types.ts";

test("computeBandSettlementSplits handles explicit shares, equal splits with band fund, and shortfall", () => {
  const equal = computeBandSettlementSplits(
    {
      venue: "Zanzabar",
      date: "2027-05-08",
      actualPayout: 600,
      actualMerchGross: 400,
      actualRoadAndRoomCost: 200,
      netYield: 800,
      bandFundPercent: 20,
    },
    [
      { id: "p1", name: "Maya", role: "band" },
      { id: "p2", name: "Devon", role: "band" },
      { id: "p3", name: "Chris", role: "band" },
      { id: "p4", name: "Tessa", role: "band" },
    ],
  );
  assert.equal(equal.bandFundAmount, 160);
  assert.equal(equal.distributableNet, 640);
  assert.equal(equal.memberPayouts.length, 4);
  assert.equal(equal.memberPayouts[0]?.amount, 160);
  assert.match(equal.receiptText, /SETTLEMENT RECEIPT — Zanzabar \(2027-05-08\)/);
  assert.match(equal.receiptText, /Band Fund \(20%\): \$160\.00/);

  const custom = computeBandSettlementSplits(
    {
      venue: "HI-FI Indy",
      actualPayout: 1000,
      actualMerchGross: 0,
      actualRoadAndRoomCost: 0,
      netYield: 1000,
    },
    [
      { id: "p1", name: "Maya", role: "band", settlementSharePercent: 50 },
      { id: "p2", name: "Devon", role: "band", settlementSharePercent: 30 },
    ],
  );
  assert.equal(custom.bandFundPercent, 20);
  assert.equal(custom.bandFundAmount, 200);
  assert.equal(custom.memberPayouts[0]?.amount, 500);
  assert.equal(custom.memberPayouts[1]?.amount, 300);

  const shortfall = computeBandSettlementSplits(
    {
      venue: "Tight Midweek",
      actualPayout: 150,
      actualMerchGross: 50,
      actualRoadAndRoomCost: 350,
      netYield: -150,
    },
    [{ id: "p1", name: "Maya", role: "band" }],
  );
  assert.equal(shortfall.bandFundAmount, 0);
  assert.equal(shortfall.memberPayouts[0]?.amount, 0);
  assert.match(shortfall.receiptText, /shortfall/);
});

test("buildVenueMemory summarizes past settled shows by venue or city", () => {
  const past: Gig = {
    id: "g-past",
    name: "Zanzabar Louisville",
    venue: "Zanzabar",
    city: "Louisville, KY",
    date: "2026-09-12",
    fee: 500,
    conf: 1,
    status: "completed",
    notes: "",
    actualPayout: 600,
    actualAttendance: 90,
    actualMerchGross: 675,
    actualRoadAndRoomCost: 350,
    productionContact: "Alex PM",
    parkingLoadInNotes: "Rear alley ramp",
  };
  const current: Gig = { ...past, id: "g-next", date: "2027-05-08", status: "lead", actualPayout: undefined };

  const mem = buildVenueMemory(current, [past, current]);
  assert.ok(mem);
  assert.equal(mem.matchType, "venue");
  assert.equal(mem.visitCount, 1);
  assert.equal(mem.avgAttendance, 90);
  assert.equal(mem.avgMerchPerHead, 7.5);
  assert.equal(mem.lastNetYield, 925);
  assert.equal(mem.lastProductionContact, "Alex PM");
  assert.match(mem.headline, /Played 1x at Zanzabar/);
});

test("estimateTourDriveLeg calculates road miles, drive hours, fuel, and fatigue flags", () => {
  const shortLeg = estimateTourDriveLeg("Nashville, TN", "Louisville, KY");
  assert.ok(shortLeg);
  assert.ok(shortLeg.miles >= 150 && shortLeg.miles <= 230);
  assert.equal(shortLeg.isFatigueLeg, false);
  assert.ok(shortLeg.estFuelCost > 25);

  const longLeg = estimateTourDriveLeg("Nashville, TN", "Chicago, IL");
  assert.ok(longLeg);
  assert.ok(longLeg.miles >= 430 && longLeg.miles <= 550);
  assert.equal(longLeg.isFatigueLeg, true);

  assert.equal(estimateTourDriveLeg("Nowhereville, ZZ", "Chicago, IL"), null);
});

test("buildTourIcsCalendar produces valid RFC 5545 VCALENDAR with booked and hold stops", () => {
  const gigs: Gig[] = [
    {
      id: "g1",
      name: "Zanzabar",
      venue: "Zanzabar",
      city: "Louisville, KY",
      date: "2027-05-08",
      fee: 500,
      conf: 1,
      status: "booked",
      notes: "Load in on time",
      loadInTime: "5:00 PM",
      setTime: "8:30 PM",
      venueAddress: "2100 S Preston St, Louisville, KY",
    },
    {
      id: "g2",
      name: "Unconfirmed Lead",
      venue: "Lead Room",
      city: "Chicago, IL",
      date: "2027-05-09",
      fee: 0,
      conf: 0.3,
      status: "lead",
      notes: "",
    },
  ];
  const ics = buildTourIcsCalendar(gigs, "The Midnight Echo");
  assert.match(ics, /^BEGIN:VCALENDAR/m);
  assert.match(ics, /SUMMARY:Zanzabar \(Louisville\\, KY\)/);
  assert.match(ics, /LOCATION:2100 S Preston St\\, Louisville\\, KY/);
  assert.match(ics, /DTSTART;VALUE=DATE:20270508/);
  assert.doesNotMatch(ics, /Lead Room/);
  assert.match(ics, /END:VCALENDAR/);
});

test("projectUsCityPoint projects known US touring cities inside SVG viewport", () => {
  const nash = projectUsCityPoint("Nashville, TN");
  const chi = projectUsCityPoint("Chicago, IL");
  assert.ok(nash && chi);
  assert.ok(nash.x > 40 && nash.x < 760);
  assert.ok(nash.y > 30 && nash.y < 410);
  assert.ok(chi.y < nash.y, "Chicago should project north (smaller y) of Nashville");
  assert.equal(projectUsCityPoint("Atlantis, ZZ"), null);
});

test("computeShowDayHudState tracks next milestone countdown and progress", () => {
  const now = new Date(2027, 4, 8, 18, 0, 0).getTime(); // 2027-05-08 6:00 PM local
  const hud = computeShowDayHudState(
    {
      date: "2027-05-08",
      loadInTime: "5:00 PM",
      soundcheckTime: "5:45 PM",
      doorsTime: "7:00 PM",
      setTime: "8:30 PM",
      curfewTime: "11:30 PM",
    },
    now,
  );
  assert.equal(hud.nextLabel, "Doors");
  assert.equal(hud.countdownText, "01:00:00");
  assert.equal(hud.progressPercent, 40);
  assert.equal(hud.milestones[0]?.state, "past");
  assert.equal(hud.milestones[2]?.state, "next");
  assert.equal(hud.milestones[3]?.state, "upcoming");
});

test("scoreCorridorDetourGap scores 10-state detour miles/fuel and validates 50-venue seed manifest", () => {
  const onRoute = scoreCorridorDetourGap({
    prevCity: "Morgantown, WV",
    candidateCity: "Pittsburgh, PA",
    nextCity: "Columbus, OH",
    estGrossYield: 950,
    roomAndRoadFixedCost: 150,
  });
  const offRoute = scoreCorridorDetourGap({
    prevCity: "Morgantown, WV",
    candidateCity: "Chicago, IL",
    nextCity: "Columbus, OH",
    estGrossYield: 950,
    roomAndRoadFixedCost: 150,
  });

  assert.ok(onRoute && offRoute);
  assert.ok(
    onRoute.detourMiles < offRoute.detourMiles,
    `Pittsburgh detour (${onRoute.detourMiles} mi) should be much smaller than Chicago detour (${offRoute.detourMiles} mi)`,
  );
  assert.ok(onRoute.detourEfficiencyScore > offRoute.detourEfficiencyScore);
  assert.ok((onRoute.estNetAfterDetourFuel ?? 0) > (offRoute.estNetAfterDetourFuel ?? 0));

  const seedRaw = readFileSync(join(process.cwd(), "data", "corridor-venues-50.json"), "utf8");
  const venues = JSON.parse(seedRaw) as Array<{
    tier: number;
    venue: string;
    city: string;
    state: string;
    capacity: number;
    calendarUrl: string;
  }>;
  assert.equal(venues.length, 50);
  assert.equal(venues.filter((v) => v.tier === 1).length, 25);
  assert.equal(venues.filter((v) => v.tier === 2).length, 25);

  const allowedStates = new Set(["WV", "PA", "OH", "KY", "TN", "NC", "VA", "DC", "IN", "IL"]);
  for (const v of venues) {
    assert.ok(allowedStates.has(v.state), `Unexpected state ${v.state}`);
    assert.ok(v.capacity >= 250 && v.capacity <= 1000, `Capacity out of 250-1000 range for ${v.venue}`);
    assert.ok(v.calendarUrl.startsWith("https://"), `HTTPS URL required for ${v.venue}`);
    assert.doesNotMatch(v.calendarUrl, /twitter\.com|x\.com/i);
    assert.ok(projectUsCityPoint(v.city), `City ${v.city} must project cleanly on tour route map`);
  }
});
