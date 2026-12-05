/**
 * Road regions (U56 J3): the land a car can drive across, so an estimate
 * "by straight line at the graph's pace" never crosses a sea. Before this,
 * `/api/today?hours=any` from Shizuoka listed Seoul at 767 minutes, then
 * Shanghai and Taipei (production, 2026-12-06), because every atlas town in
 * the world was within a budget of no limit.
 *
 * - `north_america`: the US mainland, Alaska, Canada and Mexico, one road
 *   network. Hawaii is its own (no road to it, nor between its islands).
 * - `japan`: Honshu, Kyushu and Shikoku, joined by bridges and tunnels, and
 *   Hokkaido, which a car reaches only by ferry (the Seikan Tunnel is rail):
 *   kept in one region because Google routes over that ferry and a box
 *   cannot split the Tsugaru Strait (Hokkaido's south tip, 41.40 N, is south
 *   of Honshu's north tip, 41.55 N). Okinawa, Tsushima and the Goto islands
 *   are outside the box: no road reaches them.
 * Anywhere else has no road region, and keeps the behaviour from before
 * U56: no filter, the whole graph's pace. Removing every estimate there
 * (a car near Paris had them) would be a regression; a region can be added
 * when the atlas grows there. Isomorphic: no server-only import.
 *
 * The boxes, and how to tune them: each is south, north, west, east in
 * degrees. Japan's is the box `scripts/build-drive-graph.mjs` fetches pairs
 * in; change both together. Its west edge, 129.4 E, sits between Kyushu's
 * west coast (129.5 E at Hirado) and Tsushima (129.3 E); its south edge,
 * 30.9 N, is south of Kyushu (31.0 N at Cape Sata) and north of the Amami
 * and Okinawa islands. Hawaii's is checked first because it lies inside
 * North America's longitudes. North America's reaches Mexico and Alaska
 * and stops short of Greenland (west of 50 W). road-regions.test.ts pins a
 * town on each side of every edge that matters.
 */
import type { LatLng } from "@/lib/plan/types";

export type RoadRegion = "north_america" | "japan" | "hawaii";

const within = (p: LatLng, s: number, n: number, w: number, e: number) => p.lat >= s && p.lat <= n && p.lng >= w && p.lng <= e;

export function roadRegionOf(p: LatLng): RoadRegion | null {
  if (within(p, 18.5, 22.5, -161, -154)) return "hawaii";
  if (within(p, 30.9, 45.6, 129.4, 146)) return "japan";
  if (within(p, 14, 72, -170, -50)) return "north_america";
  return null;
}

/** Whether a car can drive from one to the other: both in the same road region. */
export function sameRoadRegion(a: LatLng, b: LatLng): boolean {
  const r = roadRegionOf(a);
  return r !== null && r === roadRegionOf(b);
}

/** Whether a sea lies between them for certain: both in known regions, and not the same one. */
export function crossesSea(a: LatLng, b: LatLng): boolean {
  const ra = roadRegionOf(a), rb = roadRegionOf(b);
  return ra !== null && rb !== null && ra !== rb;
}
