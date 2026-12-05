import { describe, it, expect } from "vitest";
import { roadRegionOf, sameRoadRegion } from "@/lib/atlas/road-regions";
import { driveGraphPaceMinutesPerKm, allCities, haversineKm } from "@/lib/atlas/queries";
import { planToday } from "@/lib/today/plan";
import { towardAnswer } from "@/lib/today/toward";
import { crossesSea } from "@/lib/atlas/road-regions";

// U56 J3. Production, 2026-12-06: /api/today?hours=any from Shizuoka listed
// Seoul as a 767-minute drive, then Shanghai and Taipei. A straight-line
// estimate must never cross a sea.

describe("road regions", () => {
  it("puts each place in the land a car can cross to it from", () => {
    expect(roadRegionOf({ lat: 35.68, lng: 139.65 })).toBe("japan"); // Tokyo
    expect(roadRegionOf({ lat: 33.59, lng: 130.4 })).toBe("japan"); // Fukuoka
    expect(roadRegionOf({ lat: 41.77, lng: 140.73 })).toBe("japan"); // Hakodate, by ferry
    expect(roadRegionOf({ lat: 26.21, lng: 127.68 })).toBeNull(); // Naha, Okinawa: no road
    expect(roadRegionOf({ lat: 34.2, lng: 129.29 })).toBeNull(); // Tsushima
    expect(roadRegionOf({ lat: 37.57, lng: 126.98 })).toBeNull(); // Seoul: no atlas road region
    expect(roadRegionOf({ lat: 35.19, lng: -101.83 })).toBe("north_america"); // Amarillo
    expect(roadRegionOf({ lat: 43.65, lng: -79.38 })).toBe("north_america"); // Toronto
    expect(roadRegionOf({ lat: 21.31, lng: -157.86 })).toBe("hawaii"); // Honolulu
    expect(sameRoadRegion({ lat: 35.68, lng: 139.65 }, { lat: 37.57, lng: 126.98 })).toBe(false);
    expect(sameRoadRegion({ lat: 21.31, lng: -157.86 }, { lat: 34.05, lng: -118.24 })).toBe(false);
  });
});

describe("estimates stay on land a car can drive", () => {
  const SHIZUOKA = { lat: 34.97, lng: 138.38 };

  it("from Shizuoka with no time limit, lists only Japanese towns", () => {
    const plan = planToday(SHIZUOKA, Infinity, { betweenTowns: true, beyondGraph: true });
    const countries = new Set(plan.reachable.map((r) => r.city.country));
    expect(plan.reachable.length).toBeGreaterThan(0);
    expect([...countries]).toEqual(["Japan"]);
  });

  it("from Amarillo with no time limit, lists no town across an ocean", () => {
    const plan = planToday({ lat: 35.19, lng: -101.83 }, Infinity, { betweenTowns: true, beyondGraph: true });
    expect(plan.reachable.every((r) => roadRegionOf(r.city) === "north_america")).toBe(true);
    // The atlas does hold towns across the ocean; none got in.
    expect(allCities().some((c) => roadRegionOf(c) !== "north_america")).toBe(true);
  });

  it("keeps North America's pace at its measured 0.7227 minutes per straight km, whatever Japan adds", () => {
    expect(driveGraphPaceMinutesPerKm("north_america")).toBeCloseTo(0.7227, 4);
  });

  it("gives Japan its own, slower pace from its own pairs (16, fetched 2026-12-06)", () => {
    expect(driveGraphPaceMinutesPerKm("japan")).toBeCloseTo(0.9651, 3);
    // The whole graph's median is not either region's: Japan's 16 pairs move it.
    expect(driveGraphPaceMinutesPerKm()).not.toBe(driveGraphPaceMinutesPerKm("japan"));
  });

  it("estimates Kyoto from Shizuoka at Japan's pace, not the US's", () => {
    const plan = planToday(SHIZUOKA, 12, { betweenTowns: true, beyondGraph: true });
    const kyoto = plan.reachable.find((r) => r.city.id === "kyoto");
    expect(kyoto).toBeDefined();
    expect(kyoto!.oneWayDriveMinutes).toBeCloseTo(haversineKm(SHIZUOKA, kyoto!.city) * driveGraphPaceMinutesPerKm("japan"), 6);
  });

  it("says no road reaches a destination across a sea, in the answer the car already handles", async () => {
    const a = await towardAnswer(SHIZUOKA, { kind: "city", id: "seattle" }, 8, []);
    expect(a).toMatchObject({ status: "unknown-destination", reason: "across-sea" });
    // A town id the atlas does not have is the other reason, so the car can tell them apart (its ask, 2026-12-06).
    expect(await towardAnswer(SHIZUOKA, { kind: "city", id: "no-such-town" }, 8, [])).toMatchObject({ status: "unknown-destination", reason: "unknown-id" });
    expect(a.status === "unknown-destination" && a.message).toMatch(/across the sea/);
    expect(crossesSea(SHIZUOKA, { lat: 41.65, lng: -83.54 })).toBe(true);
  });

  it("keeps the old estimates outside every known region (a car between Paris and Brussels)", () => {
    const plan = planToday({ lat: 49.9, lng: 3.2 }, 4, { betweenTowns: true, beyondGraph: true });
    expect(plan.reach).toBe("between");
    expect(plan.reachable.map((r) => r.city.id)).toEqual(expect.arrayContaining(["paris", "brussels"]));
  });

  it("answers Fukuoka from the graph now that Japan has pairs", () => {
    const plan = planToday({ lat: 33.59, lng: 130.4 }, 8, { betweenTowns: true, beyondGraph: true });
    expect(plan.reach).toBe("hit");
    const osaka = plan.reachable.find((r) => r.city.id === "osaka");
    expect(osaka && !osaka.estimated && Math.round(osaka.oneWayDriveMinutes)).toBe(445);
  });
});
