/**
 * Build the city-to-city drive-time graph into the atlas.
 *
 * Why this exists: every plan load used to call Google's route matrix with up
 * to 50 destinations, costing $0.25 and a network round trip, to recompute
 * numbers that barely change year to year. Worse, it meant the app could not
 * suggest anywhere without a signal, which is the one thing a road trip app
 * must survive.
 *
 * Calibration, not blind trust. OSM-derived times measured 18.3% slower than
 * Google across 20 spread pairs, consistently in one direction. A consistent
 * one-way gap is a bias, and bias is correctable. This samples pairs against
 * Google, derives the factor, checks it on a HELD-OUT sample it did not learn
 * from, and stores the factor with the data. Re-derived every rebuild, never
 * hardcoded, because the number belongs to a dataset and not to a person's
 * memory of one afternoon.
 *
 *   bun run atlas:drive-graph                 # full build via ORS
 *   bun run atlas:drive-graph -- --provider=google
 *   bun run atlas:drive-graph -- --limit=10   # first 10 cities, for a dry run
 *   bun run atlas:drive-graph -- --calibrate-only
 *   bun run atlas:drive-graph -- --provider=google --max-pairs=40 --plan-only
 *                                             # a one-city top-up: see the bill, spend nothing
 */
import Database from "better-sqlite3";
import { readFileSync } from "node:fs";
import { openRouteService, googleRoutes, sleep } from "./lib/routing-providers.mjs";
import { planRequests, splitRequest, neighboursWithin, requestCap, billedElements } from "./lib/matrix-plan.mjs";
import { loadEnv } from "./lib/env.mjs";

// ---------------------------------------------------------------------------
// Knobs
// ---------------------------------------------------------------------------

/** Straight-line radius that defines "within a day's drive". 650 km is about
 *  7.2 hours at highway speed, comfortably past the 8h maximum daily budget the
 *  UI offers once road circuity is accounted for.
 *
 *  Raising it is expensive: the pair count grows with the square of this radius
 *  (it is an area). 650 km gives 5,132 US pairs; 1,000 km would be roughly
 *  12,000, and the free ORS matrix quota is measured in hundreds of pairs a
 *  day. `SNAP_RADIUS_KM` in src/lib/atlas/queries.ts is tuned against this. */
const NEIGHBOUR_RADIUS_KM = 650;

/**
 * Pairs sampled against Google to derive the factor, and a disjoint set to test
 * it on. 24 is enough for a stable median (the 20-pair pilot moved the factor
 * by under 0.01 when any single pair was dropped); 12 held out is the smallest
 * set where one bad pair cannot swing the mean error past the 10% gate on its
 * own. Both cost half a cent a pair on the reference side, so 36 pairs is
 * about 18 cents per calibration.
 */
const CALIBRATION_PAIRS = 24;
const HELDOUT_PAIRS = 12;

/** The bar the held-out check must clear, from the ship rule. */
const HELDOUT_TOLERANCE_PCT = 10;

const ATLAS = process.env.ATLAS_PATH ?? "data/atlas.sqlite";

// ---------------------------------------------------------------------------

const args = new Map(
  process.argv.slice(2).filter((a) => a.startsWith("--")).map((a) => {
    const [k, v] = a.replace(/^--/, "").split("=");
    return [k, v ?? "true"];
  })
);

const E = loadEnv();

const median = (xs) => {
  const s = [...xs].sort((x, y) => x - y);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

/**
 * Deterministic shuffle so a rerun samples the same pairs and the calibration
 * is reproducible. Math.random would make two runs incomparable.
 *
 * The seed is arbitrary; 1337 has no meaning beyond being fixed. Changing it
 * changes which pairs are sampled, so a factor derived under a new seed is not
 * directly comparable with one derived under the old: a shift in the number
 * could be the provider changing or just different roads being sampled. Keep
 * it fixed unless you intend to break that comparison, and say so in the plan.
 */
function seededPick(items, n, seed = 1337) {
  let s = seed;
  const rand = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, n);
}

// ---------------------------------------------------------------------------

const db = new Database(ATLAS);
db.pragma("journal_mode = WAL");

// Self-sufficient: an atlas exported before this table existed is still a valid
// target. The definition is duplicated from export-atlas.mjs on purpose, so this
// script never depends on the order the two were last run in.
db.exec(`
  create table if not exists city_drive_times (
    from_city_id text not null,
    to_city_id   text not null,
    minutes      real not null,
    meters       real,
    primary key (from_city_id, to_city_id)
  );
  create index if not exists cdt_from on city_drive_times(from_city_id, minutes);
  create table if not exists meta (key text primary key, value text not null);
`);

// Continental US only: latitude 24 to 50, longitude -125 to -66. That box
// drops Hawaii, Alaska and everything outside the US, which the atlas also
// holds. Deliberate: the graph is city-to-city drive times, and a pair with an
// ocean between it has no drive time. It also clips a sliver of southern Canada
// and northern Mexico, which is harmless because those cities are not in the
// atlas. Widen it only if the atlas gains drivable cities outside it.
//
// Japan's main islands too (U56 J3, 2026-12-06): lat 30.9 to 45.6, lng 129.4
// to 146, the `japan` road region of src/lib/atlas/road-regions.ts, which
// leaves out Okinawa, Tsushima and the Goto islands (no road reaches them).
// Japan and the US are an ocean apart, so no pair joins them; Seoul (126.98 E)
// is outside the box, so no pair crosses the Korea Strait either.
const cities = db.prepare(
  `select id, name, lat, lng from cities
    where (lat between 24 and 50 and lng between -125 and -66)
       or (lat between 30.9 and 45.6 and lng between 129.4 and 146)`
).all();
console.log(`continental US and Japan cities in atlas: ${cities.length}`);

// ---------------------------------------------------------------------------
// Resume by default.
//
// The free ORS tier ran out of matrix quota 13 cities into the first full build
// (172 of 5,132 pairs), so a build has to survive being run across several
// days, or being finished by a different provider. Two rules follow:
//
//   1. Never fetch a pair the table already holds. Quota and money are spent
//      once per pair, full stop.
//   2. Never recalibrate on resume. Each stored minute was divided by ONE
//      factor; a second calibration yields a slightly different one and the
//      graph would then be internally inconsistent. The stored factor is
//      reused. `--fresh` wipes rows and meta and starts over.
// ---------------------------------------------------------------------------
const fresh = args.has("fresh");
if (fresh) {
  db.exec("delete from city_drive_times; delete from meta where key like 'drive_graph%'");
  console.log("  --fresh: cleared existing graph and calibration");
}
const existingPairs = new Set(
  db.prepare("select from_city_id || '|' || to_city_id k from city_drive_times").all().map((r) => r.k)
);
const storedFactor = db.prepare("select value from meta where key = 'drive_graph_factor'").get()?.value;
const storedHeldOut = db.prepare("select value from meta where key = 'drive_graph_heldout_mean_pct'").get()?.value;
const resuming = existingPairs.size > 0 && storedFactor !== undefined;
if (resuming) {
  console.log(`  resuming: ${existingPairs.size} pairs already present, factor ${Number(storedFactor).toFixed(4)} reused`);
}

const limit = args.has("limit") ? parseInt(args.get("limit"), 10) : cities.length;
const working = cities.slice(0, limit);

/** Every directed pair inside the radius. */
const neighboursOf = (c) => neighboursWithin(c, cities, NEIGHBOUR_RADIUS_KM);

const plan = working
  .map((c) => ({
    city: c,
    neighbours: neighboursOf(c).filter((n) => !existingPairs.has(`${c.id}|${n.id}`)),
  }))
  .filter((p) => p.neighbours.length > 0);
const totalPairs = plan.reduce((s, p) => s + p.neighbours.length, 0);
console.log(`  ${totalPairs} directed pairs within ${NEIGHBOUR_RADIUS_KM} km still to fetch`);

const providerName = args.get("provider") ?? "ors";
const provider = providerName === "google"
  ? googleRoutes(E.GOOGLE_MAPS_KEY)
  : openRouteService(E.ORS_API_KEY);
const reference = googleRoutes(E.GOOGLE_MAPS_KEY);
console.log(`  provider: ${provider.name}`);

// Many origins per request. ORS counts requests, not pairs, against its daily
// quota, so one request per city (the first build's shape) spent the day on
// 13 cities. The planner packs origins that share neighbours into requests of
// up to the provider's cap; the US graph is about a dozen ORS requests.
// `--max-pairs=N` lowers the cap for a sparse top-up through Google, which
// bills every element a request computes (requestCap in lib/matrix-plan.mjs).
// `--plan-only` prints the plan and exits before any provider is called.
const cap = requestCap(args.get("max-pairs"), provider.maxRoutesPerRequest);
const requests = planRequests(plan, cap);
console.log(`  ${requests.length} matrix requests at up to ${cap} pairs each, ${billedElements(requests)} elements computed for ${totalPairs} wanted`);
if (args.has("plan-only")) { db.close(); process.exit(0); }

// ---------------------------------------------------------------------------
// Calibration
// ---------------------------------------------------------------------------

/** Ask both providers about the same pairs and return their ratio per pair. */
async function ratiosFor(pairs) {
  const out = [];
  for (const [from, to] of pairs) {
    try {
      const [mine] = await provider.durationsFromOne(from, [to]);
      await sleep(provider.pauseAfter(1));
      const [ref] = await reference.durationsFromOne(from, [to]);
      await sleep(reference.pauseAfter(1));
      if (mine && ref && ref.minutes > 0) {
        out.push({ from: from.name, to: to.name, mine: mine.minutes, ref: ref.minutes, ratio: mine.minutes / ref.minutes });
      }
    } catch (err) {
      console.warn(`  calibration pair ${from.name} -> ${to.name} failed: ${String(err.message).slice(0, 120)}`);
    }
  }
  return out;
}

async function calibrate() {
  // The reference provider needs no correction, ever. Checked first so a resume
  // that finishes an ORS-started graph through Google does not divide Google's
  // own times by ORS's factor. Every row must end up Google-equivalent; that is
  // what makes rows from two providers safe to sit in one table.
  if (provider.name === reference.name) {
    console.log("\ncalibration skipped: provider is the reference");
    return { factor: 1, heldOutMeanPct: 0, sampled: 0 };
  }
  if (resuming) {
    const storedProvider = db.prepare("select value from meta where key = 'drive_graph_provider'").get()?.value;
    // Mixed-provider resume IS supported, in exactly one direction: the reference
    // provider (Google) is always allowed, and was already returned above with
    // factor 1, because its times need no correction. What is refused here is
    // resuming through a DIFFERENT calibrated provider, whose error profile is
    // not the one the stored factor was derived from. Applying ORS's 1.17 to,
    // say, GraphHopper's times would be silently wrong in the graph forever.
    if (storedProvider !== provider.name) {
      throw new Error(
        `stored factor ${Number(storedFactor).toFixed(4)} was derived for ${storedProvider}, not ${provider.name}. ` +
        `Resuming through the reference provider (google) is always allowed; resuming through a different ` +
        `calibrated provider is not, because its error profile is not the one this factor corrects. ` +
        `Use --fresh to recalibrate for ${provider.name}, or finish with ${storedProvider} or google.`
      );
    }
    const f = Number(storedFactor);
    // A corrupt or hand-edited meta row could hold "abc" or "0". Dividing by
    // that writes NaN or Infinity into every resumed row, and SQLite will
    // either reject it against NOT NULL or, worse, store it. Same rule as a
    // fresh calibration: positive and finite, or refuse.
    if (!(f > 0) || !Number.isFinite(f)) {
      throw new Error(`stored drive_graph_factor ${JSON.stringify(storedFactor)} is not a positive finite number; use --fresh to recalibrate`);
    }
    console.log(`\ncalibration reused from the existing graph: factor ${f.toFixed(4)}, held-out ${storedHeldOut}%`);
    return { factor: f, heldOutMeanPct: Number(storedHeldOut ?? 0), sampled: 0 };
  }
  const allPairs = plan.flatMap((p) => p.neighbours.map((n) => [p.city, n]));
  const picked = seededPick(allPairs, CALIBRATION_PAIRS + HELDOUT_PAIRS);
  const fit = picked.slice(0, CALIBRATION_PAIRS);
  const heldOut = picked.slice(CALIBRATION_PAIRS);

  console.log(`\ncalibrating on ${fit.length} pairs, holding out ${heldOut.length}`);
  const fitRatios = await ratiosFor(fit);
  if (fitRatios.length === 0) throw new Error("calibration produced no usable pairs");
  // Median, not mean: one unroutable outlier should not move the factor.
  const factor = median(fitRatios.map((r) => r.ratio));
  // A zero or NaN factor would mean the reference returned zero-minute routes,
  // which is a broken sample, not a calibration. Dividing by it would publish
  // infinities. Refuse rather than store garbage with a confident label.
  if (!(factor > 0) || !Number.isFinite(factor)) {
    throw new Error(`calibration factor ${factor} is not a positive finite number; refusing to publish`);
  }
  console.log(`  factor ${factor.toFixed(4)} (provider is ${((factor - 1) * 100).toFixed(1)}% slower than reference)`);

  const heldRatios = await ratiosFor(heldOut);
  // A held-out check with no pairs in it passes trivially: mean of nothing is
  // 0, and 0 < 10%. That is what a network outage during this phase would have
  // produced, and the graph would have published as "calibrated" on zero
  // evidence. Require at least half the intended sample or refuse.
  const MIN_HELDOUT = Math.ceil(HELDOUT_PAIRS / 2);
  if (heldRatios.length < MIN_HELDOUT) {
    throw new Error(
      `held-out check has ${heldRatios.length} usable pairs, below the minimum of ${MIN_HELDOUT}; ` +
      `refusing to treat that as a pass. Check network and provider quota, then rerun.`
    );
  }
  const errs = heldRatios.map((r) => Math.abs(r.mine / factor - r.ref) / r.ref * 100);
  const meanPct = errs.reduce((s, x) => s + x, 0) / (errs.length || 1);
  console.log(`  held-out check on ${errs.length} pairs it did not learn from:`);
  console.log(`    mean ${meanPct.toFixed(1)}%  median ${median(errs).toFixed(1)}%  worst ${Math.max(...errs).toFixed(1)}%`);
  console.log(`    within ${HELDOUT_TOLERANCE_PCT}%: ${errs.filter((e) => e <= HELDOUT_TOLERANCE_PCT).length}/${errs.length}`);
  if (meanPct > HELDOUT_TOLERANCE_PCT) {
    throw new Error(
      `held-out mean error ${meanPct.toFixed(1)}% exceeds the ${HELDOUT_TOLERANCE_PCT}% bar. ` +
      `A single global factor is the wrong model for this data. Refusing to publish a graph that is quietly wrong.`
    );
  }
  return { factor, heldOutMeanPct: meanPct, sampled: fitRatios.length };
}

// ---------------------------------------------------------------------------

const { factor, heldOutMeanPct, sampled } = await calibrate();

// Written the moment calibration exists, not at the end of the run. A run cut
// off by quota or a dropped connection used to lose the factor it had just paid
// for; the next resume, seeing no stored factor, would recalibrate and could
// land on a slightly different number, so rows from the two runs would no
// longer share one correction. One factor per graph means it goes to disk first.
if (!resuming) {
  const put = db.prepare(`insert or replace into meta values (?,?)`);
  db.transaction(() => {
    put.run("drive_graph_provider", provider.name);
    put.run("drive_graph_factor", String(factor));
    put.run("drive_graph_heldout_mean_pct", heldOutMeanPct.toFixed(2));
    put.run("drive_graph_calibrated_at", new Date().toISOString());
  })();
  console.log("  calibration committed to meta before any pairs are fetched");
}
if (args.has("calibrate-only")) { db.close(); process.exit(0); }

const ins = db.prepare(
  `insert or replace into city_drive_times (from_city_id, to_city_id, minutes, meters) values (?,?,?,?)`
);
const writeBatch = db.transaction((rows) => { for (const r of rows) ins.run(...r); });

let written = 0, unroutable = 0, failedRequests = 0, sent = 0, quotaHit = false;
const t0 = Date.now();

// A request the provider rejects with a non-quota 4xx (too many locations, a
// location it cannot snap) is split by origin and retried. A 403 is the daily
// quota: every further request would fail the same way and each one counts,
// so the run stops there and resumes tomorrow. 5xx and network errors count
// as failed requests and the run carries on.
const queue = [...requests];
while (queue.length && !quotaHit) {
  const r = queue.shift();
  const elements = r.sources.length * r.destinations.length;
  try {
    const grid = await provider.durationsMatrix(r.sources, r.destinations);
    const rows = [];
    r.sources.forEach((from, si) => {
      r.destinations.forEach((to, di) => {
        // The planner promises exactly the neighbour set; a destination one
        // origin needs and another does not is computed but not kept, so the
        // graph stays the 650 km neighbour set and coverage arithmetic holds.
        if (!r.pairs.has(`${from.id}|${to.id}`)) return;
        const cell = grid[si]?.[di];
        if (!cell) { unroutable++; return; }
        rows.push([from.id, to.id, cell.minutes / factor, cell.meters]);
      });
    });
    writeBatch(rows);
    written += rows.length;
    sent++;
    console.log(`  request ${sent}: ${r.sources.length} origins x ${r.destinations.length} destinations, ${rows.length} pairs kept, ${written} written, ${queue.length} requests left, ${Math.round((Date.now() - t0) / 1000)}s`);
  } catch (err) {
    if (err.status === 403) {
      quotaHit = true;
      console.warn(`  quota exhausted after ${sent} requests: ${String(err.message).slice(0, 140)}`);
      console.warn("  the rows fetched so far are saved; rerun when the window reopens to resume");
      break;
    }
    const halves = err.status >= 400 && err.status < 500 ? splitRequest(r, cap) : [];
    if (halves.length > 0) {
      queue.unshift(...halves);
      console.warn(`  request rejected, split into ${halves.length}: ${String(err.message).slice(0, 120)}`);
    } else {
      failedRequests++;
      console.warn(`  request failed: ${String(err.message).slice(0, 140)}`);
    }
  }
  // Every path that sent a request pauses, including a rejected one that was
  // just re-queued as smaller ones. Only the quota break above skips it.
  await sleep(provider.pauseAfter(elements));
}

db.prepare(`insert or replace into meta values (?,?)`).run("drive_graph_last_run_at", new Date().toISOString());

// Coverage, reported rather than assumed. A missing pair is a city that simply
// never gets offered, which is silent unless someone counts.
const have = db.prepare(`select count(*) c from city_drive_times`).get().c;
// Coverage is against the FULL graph, not this run's slice, so a resumed build
// reports where the whole thing stands rather than how the last hour went.
const fullPairs = cities.reduce((n, c) => n + neighboursOf(c).length, 0);
const coverage = fullPairs === 0 ? 0 : (have / fullPairs) * 100;
console.log(`\ndrive graph: ${have} rows in the atlas`);
console.log(`  coverage ${have}/${fullPairs} pairs (${coverage.toFixed(1)}%), ${written} written this run`);
// built_at means "the graph is complete": every planned pair present and no
// request failed. A resume with nothing left to fetch has zero failures too, so
// zero failures alone would have stamped a 3.7% graph as finished; the dry run
// that caught it is in the plan file. A partial graph leaves it absent.
if (failedRequests === 0 && have >= fullPairs) {
  db.prepare(`insert or replace into meta values (?,?)`).run("drive_graph_built_at", new Date().toISOString());
  console.log("  graph complete; drive_graph_built_at written");
}
console.log(`  unroutable ${unroutable}, failed requests ${failedRequests}`);
console.log(`  calibration factor ${factor.toFixed(4)} from ${sampled} pairs, held-out mean error ${heldOutMeanPct.toFixed(1)}%`);
db.pragma("wal_checkpoint(TRUNCATE)");
db.close();
// Exit codes. 0: the graph is complete. 1: some requests failed for a reason
// other than quota; look at the warnings before rerunning. 2: the daily quota
// closed the run; rerunning unattended is safe once the window reopens, since
// resume skips every pair already stored. The scratchpad waiter treats 2 as
// "sleep ten minutes and try again" and 1 as "stop for a human". Nothing in CI
// or the deploy runs this script: the atlas is a committed file, and a partial
// graph is visible as an absent drive_graph_built_at rather than as an exit code.
process.exit(failedRequests > 0 ? 1 : quotaHit ? 2 : 0);
