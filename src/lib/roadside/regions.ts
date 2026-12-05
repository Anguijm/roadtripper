/**
 * The parts of the world the roadside store is built for, one extract each
 * (U56, 2026-12-05). A build declares its region, keeps only the stops
 * inside it and removes only unseen stops inside it, so building Japan
 * cannot delete a US stop and a US rebuild cannot delete a Japanese one.
 *
 * Japan is a box around its islands, Yonaguni (24.4 N, 122.9 E) to the
 * north of Hokkaido and out to Minami-Torishima (154 E). The United States
 * is everything outside it: its extract reaches from Guam and the Northern
 * Marianas (13 to 20.6 N, 145 E, all south of the box) to Alaska and the
 * Virgin Islands. The US store held no stop inside this box (checked
 * 2026-12-05 on the store built 2026-09-28).
 */

export type StoreRegion = "us" | "jp";
export const STORE_REGIONS: readonly StoreRegion[] = ["us", "jp"];

export const JAPAN_BOX = { minLat: 24, maxLat: 46, minLng: 122, maxLng: 154 } as const;

const inJapanBox = (lat: number, lng: number) =>
  lat >= JAPAN_BOX.minLat && lat <= JAPAN_BOX.maxLat && lng >= JAPAN_BOX.minLng && lng <= JAPAN_BOX.maxLng;

/** Whether a position belongs to a region. */
export function inRegion(region: StoreRegion, lat: number, lng: number): boolean {
  return region === "jp" ? inJapanBox(lat, lng) : !inJapanBox(lat, lng);
}

/** The same test as a SQL condition on `lat` and `lng`, for the store's removal step. */
export function regionWhere(region: StoreRegion): string {
  const b = JAPAN_BOX;
  const inside = `(lat BETWEEN ${b.minLat} AND ${b.maxLat} AND lng BETWEEN ${b.minLng} AND ${b.maxLng})`;
  return region === "jp" ? inside : `NOT ${inside}`;
}

/** A `--region` value, or null when it names no region. */
export function storeRegionFrom(raw: string | undefined): StoreRegion | null {
  return (STORE_REGIONS as readonly string[]).includes(raw ?? "") ? (raw as StoreRegion) : null;
}
