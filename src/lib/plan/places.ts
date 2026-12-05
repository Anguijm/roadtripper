/**
 * Towns that can name where a cut day ends (Gauntlet U19). The atlas names
 * a cut only when one of its towns is within NEAR_CUT_KM, and on 9,064
 * measured day ends that was 13 %: the atlas is curated cities, a few
 * hundred across the country. A plain list of US places (GeoNames, CC BY
 * 4.0; `scripts/build-places.mjs`) names far more: 72 % at 5,000 people or
 * more (U19), 89 % at 1,000 or more (U36, the operator's choice, measured
 * on the same 9,414 day ends). The list only names; the towns that fit,
 * with their places, stay the atlas.
 *
 * Pure: the route and the list in, the towns on the road out. The plan
 * page calls `placesForRoute` once per render, on the server, so the
 * client gets the few dozen towns near its road and never the list.
 */
import "server-only";
import { projectOntoPolyline, decodePolyline, type LatLng } from "@/lib/routing/polyline";
import { corridorTiles } from "@/lib/roadside/corridor";
import { ON_ROAD_KM, type NamedPoint } from "@/lib/roadside/anchor";
import PLACES from "./places-us.json";
import PLACES_JP from "./places-jp.json";

/**
 * One row of the list: name, state, latitude, longitude. Japan's rows (U56
 * J2, `scripts/build-places-jp.mjs`, from OpenStreetMap) carry the Japanese
 * name where a US row carries its state, so only the name and the position
 * are read here; `stateFor` in today/towns.ts reads the US list alone.
 */
export type PlaceRow = readonly [string, string, number, number];

/** Both lists, US and Japan, once. A route is in one country, so the other's rows fail the box test at once. */
const ALL_PLACES: readonly PlaceRow[] = [...(PLACES as unknown as PlaceRow[]), ...(PLACES_JP as unknown as PlaceRow[])];

/**
 * The towns within `bufferKm` of the route, each once. The tiles' padded
 * boxes find the few candidates near each stretch, so a town is projected
 * onto a 25 km stretch and not onto the whole route: 7,000 towns against
 * an 800 km road is a few thousand projections, not millions.
 */
export function placesNearRoute(route: readonly LatLng[], places: readonly PlaceRow[], bufferKm = ON_ROAD_KM): NamedPoint[] {
  if (route.length < 2) return [];
  const tiles = corridorTiles(route as LatLng[], { bufferKm });
  const out = new Map<number, NamedPoint>();
  for (const tile of tiles) {
    const { minLat, maxLat, minLng, maxLng } = tile.box;
    for (let i = 0; i < places.length; i++) {
      if (out.has(i)) continue;
      const [name, , lat, lng] = places[i];
      if (lat < minLat || lat > maxLat || lng < minLng || lng > maxLng) continue;
      if (projectOntoPolyline({ lat, lng }, tile.points).distanceKm <= bufferKm) out.set(i, { name, lat, lng });
    }
  }
  return [...out.values()];
}

/** The towns on an encoded route's road, from the bundled list; none for a route that will not decode. */
export function placesForRoute(encodedPolyline: string): NamedPoint[] {
  try {
    return placesNearRoute(decodePolyline(encodedPolyline), ALL_PLACES);
  } catch {
    return [];
  }
}
