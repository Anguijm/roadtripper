import "server-only";
import type Database from "better-sqlite3";
import { atlasDb } from "./db";
import type { City } from "@/lib/urban-explorer/cityAtlas";
import { MAX_REASON_LENGTH, type LiteWaypoint } from "@/lib/routing/scoring";
import type { NeighborhoodLite } from "@/lib/urban-explorer/types";
import { WaypointTypeSchema, CityTierSchema } from "@/lib/urban-explorer/cityAtlas";
import { roadRegionOf, type RoadRegion } from "./road-regions";

/**
 * R1 #2: the atlas is produced by our own export, but "our own" is not the same
 * as "guaranteed in step with this code". If the upstream pipeline adds a
 * waypoint type and the atlas is re-exported before this app is redeployed, an
 * unvalidated cast would put an unknown string into code that switches on the
 * enum, and the failure would surface as a scoring oddity rather than an error.
 * These narrow at the boundary and fall back to the value the rest of the app
 * treats as "nothing special".
 */
const FALLBACK_TYPE = "landmark" as const;
const FALLBACK_TIER = "tier3" as const;

// `unknown` rather than `string`: the column is NOT NULL, but the point of this
// helper is to survive the atlas disagreeing with this code, and a null or
// missing value is one way it could. `safeParse` rejects anything that is not
// one of the enum strings, so widening the input costs nothing.
function safeWaypointType(v: unknown) {
  const parsed = WaypointTypeSchema.safeParse(v);
  if (parsed.success) return parsed.data;
  console.warn(`[atlas] unknown waypoint type ${JSON.stringify(v)}, treating as ${FALLBACK_TYPE}`);
  return FALLBACK_TYPE;
}

function safeCityTier(v: unknown) {
  const parsed = CityTierSchema.safeParse(v);
  if (parsed.success) return parsed.data;
  // Same treatment as waypoint types: a tier this code does not know is a sign
  // the upstream pipeline moved before this app was redeployed, and that is
  // worth one line in the logs rather than a silent downgrade to tier3.
  console.warn(`[atlas] unknown city tier ${JSON.stringify(v)}, treating as ${FALLBACK_TIER}`);
  return FALLBACK_TIER;
}

/**
 * R1 #4: every id becomes one bound parameter. SQLite's compiled limit is far
 * above anything this app produces: the only caller caps at
 * `MAX_WAYPOINT_CITIES = 10`, defined in `src/lib/routing/recommend.ts`. The
 * bound is asserted here anyway so the guarantee lives next to the query rather
 * than in a constant in another file that could be raised without anyone
 * looking here.
 *
 * If you raise this: SQLite's own ceiling is SQLITE_MAX_VARIABLE_NUMBER (32,766
 * in the bundled build), so anything under a few thousand is safe; raise
 * MAX_WAYPOINT_CITIES in recommend.ts and this together; and extend the
 * "several cities at once" case in src/lib/atlas/__tests__/queries.test.ts,
 * which is the test that would catch the two drifting apart.
 */
const MAX_BOUND_CITY_IDS = 100;

/**
 * Every query the app needs against the local atlas.
 *
 * Rows come back already shaped like the types the rest of the app used when
 * this data arrived from Firestore, so callers upstream did not have to change
 * shape when the source did.
 */

interface CityRow {
  id: string; name: string; country: string | null; region: string | null;
  tier: string | null; vibe_class: string | null; lat: number; lng: number;
}

/** All cities. 277 rows, so there is no reason to filter in SQL. */
export function allCities(): City[] {
  // Deliberately NOT wrapped in try/catch. Round 3 asked for one so a locked
  // file would degrade to "no candidates"; round 4 pointed out that this masks
  // a broken atlas as an empty result, which is worse. The caller that matters
  // (`findCitiesInRadius`, invoked under `Promise.allSettled` in the plan page)
  // already turns a rejection into a visible "couldn't load candidates" state,
  // so letting this throw reaches the user as an honest failure rather than a
  // silently empty map.
  const rows = atlasDb()
    .prepare<[], CityRow>(
      `select id, name, country, region, tier, vibe_class, lat, lng from cities`
    )
    .all();
  return rows.map((r) => ({
    id: r.id,
    // Trimmed: Firestore holds "Yokohama " with a trailing space (1 of 304
    // towns, 2026-12-06), which the car's rows and "Yokohama fits today" carried.
    name: r.name.trim(),
    country: r.country ?? "",
    region: r.region ?? "",
    tier: safeCityTier(r.tier),
    lat: r.lat,
    lng: r.lng,
    ...(r.vibe_class ? { vibeClass: r.vibe_class as NonNullable<City["vibeClass"]> } : {}),
  }));
}

export function clipReason(raw: unknown): string | null {
  // SQLite columns are typed by affinity, not by contract: a row can hold a
  // number or a blob in a TEXT column, and this atlas is rebuilt from an
  // external export. Anything that is not a string is "no reason", the same
  // way safeWaypointType treats an unknown type, rather than a crash on
  // .trim().
  if (typeof raw !== "string") return null;
  const s = raw.trim();
  if (!s) return null;
  if (s.length <= MAX_REASON_LENGTH) return s;
  // Cut one short of the limit so the single-character ellipsis keeps the
  // result at exactly MAX_REASON_LENGTH, never one over it.
  return s.slice(0, MAX_REASON_LENGTH - 1).trimEnd() + "…";
}

interface WaypointRow {
  id: string; city_id: string; neighborhood_id: string | null;
  name: string; description: string | null; type: string;
  lat: number; lng: number; trending_score: number | null;
}

const toLite = (r: WaypointRow): LiteWaypoint & { description: string | null; lat: number; lng: number } => ({
  id: r.id,
  cityId: r.city_id,
  name: r.name,
  type: safeWaypointType(r.type),
  trendingScore: r.trending_score ?? 0,
  neighborhoodId: r.neighborhood_id,
  // Untrusted. Generated upstream by Gemini in city-atlas-service, not written
  // by anyone here. It must only ever be rendered as text: no
  // dangerouslySetInnerHTML, no markdown-to-HTML, no template interpolation
  // into markup. CLAUDE.md and the council's security persona both enforce
  // this at review time; this comment is so the next reader knows why.
  // Cut here, at the read, so no screen can be handed more than a sentence
  // or two; blank becomes null so "no reason" is one value everywhere.
  description: clipReason(r.description),
  lat: r.lat,
  lng: r.lng,
});

/**
 * Waypoints for a set of cities. Replaces the Firestore `where city_id in [...]`
 * query, which was capped at 10 cities by Firestore's `in` limit; SQLite has no
 * such cap, so the caller's own limit is the only one left.
 */
export function waypointsForCities(cityIds: readonly string[]) {
  if (cityIds.length === 0) return [];
  if (cityIds.length > MAX_BOUND_CITY_IDS) {
    throw new Error(
      `waypointsForCities called with ${cityIds.length} ids, above the ${MAX_BOUND_CITY_IDS} bound-parameter ceiling`
    );
  }
  const holes = cityIds.map(() => "?").join(",");
  return atlasDb()
    .prepare<string[], WaypointRow>(
      `select id, city_id, neighborhood_id, name, description, type, lat, lng, trending_score
         from waypoints where city_id in (${holes})`
    )
    .all(...cityIds)
    .map(toLite);
}

/**
 * Where each of these places is (the car endpoint, docs/car-api.md): the
 * ranking pipeline's LiteWaypoint carries no coordinates, and a car needs
 * them to put a place on the map and to navigate there. Ids not in the
 * atlas are left out. Bounded like `waypointsForCities`.
 */
export function waypointCoords(idsIn: readonly string[]): Map<string, { lat: number; lng: number }> {
  const ids = [...new Set(idsIn)];
  if (ids.length === 0) return new Map();
  if (ids.length > MAX_BOUND_CITY_IDS) {
    throw new Error(`waypointCoords called with ${ids.length} ids, above the ${MAX_BOUND_CITY_IDS} bound-parameter ceiling`);
  }
  const holes = ids.map(() => "?").join(",");
  const rows = atlasDb()
    .prepare<string[], { id: string; lat: number; lng: number }>(`select id, lat, lng from waypoints where id in (${holes})`)
    .all(...ids);
  return new Map(rows.map((r) => [r.id, { lat: r.lat, lng: r.lng }]));
}

/**
 * Waypoints inside a bounding box, via the R-tree. This is the query Firestore
 * could not answer and the reason the atlas moved here: stage 4 walks a route
 * polyline and asks this for each segment.
 */
export function waypointsInBox(minLng: number, maxLng: number, minLat: number, maxLat: number) {
  return atlasDb()
    .prepare<[number, number, number, number], WaypointRow>(
      `select w.id, w.city_id, w.neighborhood_id, w.name, w.description, w.type,
              w.lat, w.lng, w.trending_score
         from waypoint_rtree r
         join waypoints w on w.rowid = r.rowid
        where r.minLng >= ? and r.maxLng <= ? and r.minLat >= ? and r.maxLat <= ?`
    )
    .all(minLng, maxLng, minLat, maxLat)
    .map(toLite);
}

interface NeighborhoodRow {
  id: string; name: string; summary: string | null; trending_score: number | null;
}

/** Neighborhoods for one city, richest first. */
export function neighborhoodsForCity(cityId: string, limit: number): NeighborhoodLite[] {
  return atlasDb()
    .prepare<[string, number], NeighborhoodRow>(
      `select id, name, summary, trending_score from neighborhoods
        where city_id = ? order by trending_score desc limit ?`
    )
    .all(cityId, limit)
    .map((r) => ({
      id: r.id,
      name: { en: r.name },
      ...(r.summary ? { summary: { en: r.summary } } : {}),
      trending_score: r.trending_score ?? 0,
    }));
}

// ---------------------------------------------------------------------------
// Drive-time graph
//
// Built by scripts/build-drive-graph.mjs. Replaces a live route-matrix call
// that cost $0.25 per cache-cold plan load and made the app useless without a
// signal, which on a road trip is exactly when it is needed.
// ---------------------------------------------------------------------------

/**
 * How far an arbitrary point may be from an atlas city and still be treated as
 * that city for graph purposes.
 *
 * 40 km is roughly a metro's outer edge. The error this introduces is the drive
 * from where you really are to that city centre, which at a day's-drive scale
 * is small; but it IS an error, so `snapToCity` returns the distance and lets
 * the caller decide rather than hiding it.
 *
 * It is coupled to `NEIGHBOUR_RADIUS_KM` (650 km) in scripts/build-drive-graph.mjs:
 * the graph is built from city centres, so snapping moves the origin by up to
 * 40 km and cities near the 650 km edge can be off by that much, about 25
 * minutes of driving. Raise this and that edge error grows with it.
 */
export const SNAP_RADIUS_KM = 40;

const EARTH_KM = 6371;
const rad = (x: number) => (x * Math.PI) / 180;

export function haversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  // h is mathematically in [0, 1] but floating point can nudge it just past 1
  // for antipodal-ish points, and asin(>1) is NaN. A NaN distance would make
  // every comparison in snapToCity false and silently return null.
  return 2 * EARTH_KM * Math.asin(Math.sqrt(Math.min(1, h)));
}

/** The atlas city nearest a point, if one is close enough to stand in for it. */
export function snapToCity(
  point: { lat: number; lng: number },
  maxKm: number = SNAP_RADIUS_KM
): { city: City; distanceKm: number } | null {
  let best: { city: City; distanceKm: number } | null = null;
  for (const c of allCities()) {
    const d = haversineKm(point, c);
    if (d <= maxKm && (best === null || d < best.distanceKm)) best = { city: c, distanceKm: d };
  }
  return best;
}

export interface DriveTimeRow {
  cityId: string;
  minutes: number;
  meters: number | null;
}

/**
 * Cities reachable from `fromCityId` within `maxMinutes`, nearest first.
 *
 * Returns an empty array both when the city has no graph rows and when nothing
 * is in range. Those mean different things, so `hasDriveGraphFor` exists to
 * tell them apart: the first is missing data and should fall back to the API,
 * the second is a real answer.
 */
export function driveTimesFrom(fromCityId: string, maxMinutes: number): DriveTimeRow[] {
  // Throws on a broken or locked atlas. It used to catch and return [], which
  // the caller could not tell apart from "nothing within range", so a database
  // error became a confident empty map with no API fallback. The caller's job
  // is to turn a throw into a miss; this function's job is not to hide it.
  return atlasDb()
    .prepare<[string, number], { to_city_id: string; minutes: number; meters: number | null }>(
      `select to_city_id, minutes, meters from city_drive_times
        where from_city_id = ? and minutes <= ? order by minutes asc`
    )
    .all(fromCityId, maxMinutes)
    .map((r) => ({ cityId: r.to_city_id, minutes: r.minutes, meters: r.meters }));
}

let radiiCache: Map<string, number> | null = null;

/** Each city's own radius in km (the registry's maxRadiusKm: 25 for a metro, 10 a town, 3 a village). */
export function cityRadiiKm(): ReadonlyMap<string, number> {
  if (radiiCache) return radiiCache;
  const rows = atlasDb()
    .prepare<[], { id: string; r: number | null }>(`select id, max_radius_km r from cities`)
    .all();
  radiiCache = new Map(rows.filter((x) => typeof x.r === "number" && x.r > 0).map((x) => [x.id, x.r as number]));
  return radiiCache;
}

/** Whether the graph knows anything at all about this city. */
export function hasDriveGraphFor(cityId: string): boolean {
  // Same rule as driveTimesFrom: a broken or locked atlas throws. Returning
  // false here would read as "no graph, use the API" and hide the fault from
  // the caller, which already logs and falls back on a throw.
  const row = atlasDb()
    .prepare<[string], { c: number }>(
      `select count(*) c from city_drive_times where from_city_id = ? limit 1`
    )
    .get(cityId);
  return (row?.c ?? 0) > 0;
}

// Prepared statements, by SQL text, for queries called several times per
// request. atlasDb() is one read-only handle for the life of the process, so
// a statement prepared on it stays valid. Other queries in this file prepare
// per call because they run once per request; use this where a query runs in
// a loop.
const prepared = new Map<string, ReturnType<Database.Database["prepare"]>>();
function stmt<P extends unknown[], R>(sql: string) {
  let s = prepared.get(sql);
  if (!s) {
    s = atlasDb().prepare(sql);
    prepared.set(sql, s);
  }
  return s as Database.Statement<P, R>;
}

/** Stored one-way minutes for one directed pair, or null when the graph has
 *  no row for it: the pair is farther apart than the build's neighbourhood,
 *  or one id is unknown. The neighbourhood is `NEIGHBOUR_RADIUS_KM` (650 km,
 *  straight line) in scripts/build-drive-graph.mjs; only pairs inside it are
 *  ever fetched, so absence here means "not built", never "unroutable". */
export function driveMinutesBetween(fromCityId: string, toCityId: string): number | null {
  const row = stmt<[string, string], { minutes: number }>(
    `select minutes from city_drive_times where from_city_id = ? and to_city_id = ?`
  ).get(fromCityId, toCityId);
  return row ? row.minutes : null;
}

let pacePerKm: number | null = null;
/** The median measured on 2026-09-27 over 5,132 pairs; only used if the graph is empty. */
const FALLBACK_PACE_MIN_PER_KM = 0.7355;

/**
 * The graph's median pace in minutes per straight-line kilometre, for
 * estimating a pair the graph does not hold. Median, not mean, so a few
 * mountain or coastal pairs do not pull it. Computed once per process from
 * every stored pair (about 5,000 rows, a few milliseconds) and cached; the
 * atlas is read-only for the life of the process, so it cannot go stale.
 * Measured 0.7355 on 2026-09-27, about 82 km/h as the crow flies.
 */
export function driveGraphPaceMinutesPerKm(region: RoadRegion | null = null): number {
  // Per road region (U56 J3): Japan's roads are slower than North America's,
  // and a Japanese pair in the median would move every US estimate. With a
  // region that has no pairs yet, the whole graph's median stands in.
  if (region !== null) {
    const own = regionPaces().get(region);
    if (own !== undefined) return own;
  }
  if (pacePerKm !== null) return pacePerKm;
  const rows = atlasDb()
    .prepare<[], { minutes: number; alat: number; alng: number; blat: number; blng: number }>(
      `select t.minutes, a.lat as alat, a.lng as alng, b.lat as blat, b.lng as blng
         from city_drive_times t
         join cities a on a.id = t.from_city_id
         join cities b on b.id = t.to_city_id`
    )
    .all();
  const paces = rows
    .map((r) => {
      const km = haversineKm({ lat: r.alat, lng: r.alng }, { lat: r.blat, lng: r.blng });
      return km > 0 ? r.minutes / km : NaN;
    })
    .filter((x) => Number.isFinite(x))
    .sort((x, y) => x - y);
  if (paces.length === 0) {
    // An empty graph cannot reach this in practice: the today screen only
    // asks for a pace after planToday found graph rows for the origin. If it
    // ever does, an estimate labelled "roughly" is still better than a crash,
    // so the last measured value stands in, and the log says so.
    console.error("[atlas] drive graph has no pairs; using the last measured pace 0.7355 min/km");
    pacePerKm = FALLBACK_PACE_MIN_PER_KM;
    return pacePerKm;
  }
  pacePerKm = paces[Math.floor(paces.length / 2)];
  return pacePerKm;
}

let regionPaceCache: Map<RoadRegion, number> | null = null;
/** The median minutes per straight kilometre of each road region's own pairs (both ends in it). */
function regionPaces(): Map<RoadRegion, number> {
  if (regionPaceCache) return regionPaceCache;
  const rows = atlasDb()
    .prepare<[], { minutes: number; alat: number; alng: number; blat: number; blng: number }>(
      `select t.minutes, a.lat as alat, a.lng as alng, b.lat as blat, b.lng as blng
         from city_drive_times t
         join cities a on a.id = t.from_city_id
         join cities b on b.id = t.to_city_id`
    )
    .all();
  const by = new Map<RoadRegion, number[]>();
  for (const r of rows) {
    const a = { lat: r.alat, lng: r.alng }, b = { lat: r.blat, lng: r.blng };
    const region = roadRegionOf(a);
    if (region === null || region !== roadRegionOf(b)) continue;
    const km = haversineKm(a, b);
    if (!(km > 0)) continue;
    const list = by.get(region) ?? [];
    list.push(r.minutes / km);
    by.set(region, list);
  }
  regionPaceCache = new Map([...by].map(([region, paces]) => {
    paces.sort((x, y) => x - y);
    return [region, paces[Math.floor(paces.length / 2)]];
  }));
  return regionPaceCache;
}

/** Provenance, so a caller (or a human) can see what built the graph and how
 *  well the calibration held up on data it did not learn from. */
export function driveGraphInfo(): {
  provider: string | null;
  factor: number | null;
  heldOutMeanPct: number | null;
  builtAt: string | null;
  rows: number;
} {
  try {
    const db = atlasDb();
    const meta = (k: string) =>
      db.prepare<[string], { value: string }>("select value from meta where key = ?").get(k)?.value ?? null;
    const rows = db.prepare<[], { c: number }>("select count(*) c from city_drive_times").get()?.c ?? 0;
    const f = meta("drive_graph_factor");
    const h = meta("drive_graph_heldout_mean_pct");
    return {
      provider: meta("drive_graph_provider"),
      factor: f === null ? null : Number(f),
      heldOutMeanPct: h === null ? null : Number(h),
      builtAt: meta("drive_graph_built_at"),
      rows,
    };
  } catch {
    return { provider: null, factor: null, heldOutMeanPct: null, builtAt: null, rows: 0 };
  }
}
