import { describe, it, expect } from "vitest";
import { townNameJa } from "@/lib/atlas/towns-ja";
import { allCities } from "@/lib/atlas/queries";
import { towardAnswer } from "@/lib/today/toward";
import { todayAnswer } from "@/lib/today/api";

// U56 J4b: an atlas town in Japan carries its Japanese name, from
// OpenStreetMap through scripts/build-towns-ja.mjs.

describe("a town's Japanese name", () => {
  it("is OpenStreetMap's official name for the five towns in Japan", () => {
    expect(townNameJa("tokyo")).toBe("東京都");
    expect(townNameJa("yokohama")).toBe("横浜市");
    expect(townNameJa("kyoto")).toBe("京都市");
    expect(townNameJa("osaka")).toBe("大阪市");
    expect(townNameJa("fukuoka")).toBe("福岡市");
  });

  it("is null for a US town and for a key every object has", () => {
    expect(townNameJa("amarillo")).toBeNull();
    expect(townNameJa("toString")).toBeNull();
    expect(townNameJa("__proto__")).toBeNull();
  });

  // The guard for J5: towns added in Japan without rerunning the build would
  // show their English alone, and this says so.
  it("exists for every atlas town in Japan", () => {
    const japan = allCities().filter((c) => c.country === "Japan");
    expect(japan.length).toBeGreaterThanOrEqual(5);
    expect(japan.filter((c) => townNameJa(c.id) === null).map((c) => c.id)).toEqual([]);
  });
});

describe("the atlas's town names", () => {
  it("carry no stray spaces (Firestore holds 'Yokohama ')", () => {
    const names = allCities().map((c) => c.name);
    expect(names.filter((n) => n !== n.trim())).toEqual([]);
    expect(allCities().find((c) => c.id === "yokohama")?.name).toBe("Yokohama");
  });
});

describe("the car's town rows", () => {
  it("carry a Japan town's Japanese, and the destination's", async () => {
    const a = await towardAnswer({ lat: 34.97, lng: 138.38 }, { kind: "city", id: "kyoto" }, 8, []);
    if (a.status !== "ok") throw new Error(`expected ok, got ${a.status}`);
    const towns = a.stops.filter((r) => r.type === "town");
    expect(towns.length).toBeGreaterThan(0);
    for (const t of towns) expect(t.nameJa).toBe(townNameJa(t.id));
    expect(towns.find((t) => t.id === "kyoto")?.nameJa).toBe("京都市");
  });

  it("carry null on every US town", async () => {
    const a = await towardAnswer({ lat: 42.33, lng: -83.05 }, { kind: "city", id: "louisville" }, 5, []);
    if (a.status !== "ok") throw new Error(`expected ok, got ${a.status}`);
    const towns = a.stops.filter((r) => r.type === "town");
    expect(towns.length).toBeGreaterThan(0);
    expect(towns.every((t) => t.nameJa === null)).toBe(true);
  });
});

// The car's ask (2026-12-06): a drive with no destination uses plain
// /api/today, so its towns and `here` carry the Japanese too, and toward's
// destination for the title "Toward Kyoto".
describe("the car's other Japanese names", () => {
  it("are on /api/today's town rows and its here, from Tokyo Station", async () => {
    const a = await todayAnswer({ lat: 35.68, lng: 139.76 }, 4, []);
    if (a.status !== "ok") throw new Error(`expected ok, got ${a.status}`);
    expect(a.here.nameJa).toBe("東京都");
    expect(a.towns.find((t) => t.id === "yokohama")?.nameJa).toBe("横浜市");
  });

  it("are null on /api/today in the US", async () => {
    const a = await todayAnswer({ lat: 35.2073, lng: -101.8338 }, 5, []);
    if (a.status !== "ok") throw new Error(`expected ok, got ${a.status}`);
    expect(a.here.nameJa).toBeNull();
    expect(a.towns.every((t) => t.nameJa === null)).toBe(true);
  });

  it("are on toward's here and destination", async () => {
    const a = await towardAnswer({ lat: 35.68, lng: 139.76 }, { kind: "point", at: { lat: 35.01, lng: 135.77 } }, 6, []);
    if (a.status !== "ok") throw new Error(`expected ok, got ${a.status}`);
    expect(a.here.nameJa).toBe("東京都");
    expect(a.destination.cityId).toBe("kyoto");
    expect(a.destination.nameJa).toBe("京都市");
  });
});
