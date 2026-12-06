import { describe, it, expect } from "vitest";
import { placesForRoute, withJapanese } from "../places";
import JP from "../places-jp.json";
import type { LatLng } from "@/lib/routing/polyline";

/** Google's encoded polyline, the format the Routes API returns; a test-only encoder. */
function encode(points: LatLng[]): string {
  let out = "", pLat = 0, pLng = 0;
  const one = (v: number) => {
    let n = v < 0 ? ~(v << 1) : v << 1;
    let s = "";
    while (n >= 0x20) { s += String.fromCharCode((0x20 | (n & 0x1f)) + 63); n >>= 5; }
    return s + String.fromCharCode(n + 63);
  };
  for (const p of points) {
    const lat = Math.round(p.lat * 1e5), lng = Math.round(p.lng * 1e5);
    out += one(lat - pLat) + one(lng - pLng);
    pLat = lat; pLng = lng;
  }
  return out;
}

/** A straight road through these points, a point every kilometre or so. */
function road(...stops: LatLng[]): LatLng[] {
  const pts: LatLng[] = [];
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i], b = stops[i + 1];
    for (let k = 0; k < 100; k++) pts.push({ lat: a.lat + ((b.lat - a.lat) * k) / 100, lng: a.lng + ((b.lng - a.lng) * k) / 100 });
  }
  pts.push(stops[stops.length - 1]);
  return pts;
}

describe("Japanese towns name a day's end on a Japanese road (U56 J2)", () => {
  it("holds Japan's municipalities (Tokyo's special wards among them) with both names", () => {
    const rows = JP as unknown as Array<[string, string, number, number]>;
    expect(rows.length).toBeGreaterThan(1500);
    expect(rows).toContainEqual(["Takayama, Gifu", "高山市", 36.1396, 137.251]);
    expect(rows).toContainEqual(["Hakone, Kanagawa", "箱根町", 35.2324, 139.1069]);
    // Two towns an English reader would confuse, told apart by prefecture (U56 J4a critic).
    expect(rows.filter(([en]) => en.startsWith("Kawagoe, ")).map(([en]) => en).sort()).toEqual(["Kawagoe, Mie", "Kawagoe, Saitama"]);
    expect(rows.filter(([en]) => en.includes(", ")).length).toBeGreaterThan(1650);
    expect(rows.every(([en, ja]) => /^[^぀-ヿ㐀-鿿]+$/.test(en) && /[぀-ヿ㐀-鿿]/.test(ja))).toBe(true);
  });

  it("names Takayama on a road through it, and no US town", () => {
    const found = placesForRoute(encode(road({ lat: 36.0, lng: 137.0 }, { lat: 36.1396, lng: 137.251 }, { lat: 36.3, lng: 137.5 })));
    expect(found.map((p) => p.name)).toContain("Takayama, Gifu (高山市)");
    expect(found.every((p) => p.lng > 122 && p.lng < 154)).toBe(true);
  });

  it("names no Japanese town on a US road (US control)", () => {
    const found = placesForRoute(encode(road({ lat: 35.2, lng: -101.8 }, { lat: 33.6, lng: -101.9 })));
    expect(found.length).toBeGreaterThan(0);
    expect(found.every((p) => p.lng < -60)).toBe(true);
  });
});

// U56 J4b: a day's end in Japan is named in English with the Japanese after it.
describe("Japan's day-end names", () => {
  it("read 'Kawagoe, Mie (川越町)'", () => {
    expect(withJapanese(["Kawagoe, Mie", "川越町", 35.0178, 136.6796])[0]).toBe("Kawagoe, Mie (川越町)");
  });
  it("say a town named as its prefecture once: Tokyo (東京都)", () => {
    expect(withJapanese(["Tokyo, Tokyo", "東京都", 35.68, 139.69])[0]).toBe("Tokyo (東京都)");
    expect(withJapanese(["Kawagoe, Mie", "川越町", 35.0, 136.7])[0]).toBe("Kawagoe, Mie (川越町)");
  });

  it("keep the English alone where the Japanese is missing", () => {
    expect(withJapanese(["Somewhere", "", 35, 136])[0]).toBe("Somewhere");
  });
});
