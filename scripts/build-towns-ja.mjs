/**
 * The Japanese name of each atlas town in Japan (U56 J4b), from the Japan
 * roadside extract:
 *
 *   node scripts/build-towns-ja.mjs data/osm/japan-roadside.ndjson data/atlas.sqlite
 *
 * Written to src/lib/atlas/towns-ja.json as { "<atlas city id>": "<Japanese>" },
 * sorted, so a rebuild from the same extract and atlas is the same file. Run
 * it again after the atlas gains towns in Japan (J5).
 *
 * Why not the registry's `vernacularName` (city-atlas-service,
 * configs/global_city_cache.json), which the U56 spec first named: it is an
 * epithet field, not a name. Kyoto's pairs 京都 with "The Thousand-Year
 * Capital", and Fukuoka's is 博多 (Hakata), an old district, not 福岡.
 *
 * The match: OpenStreetMap's `place=city|town|village` points whose
 * `name:en` folds to the atlas name, nearest within MATCH_KM of the atlas
 * point. The distance settles same-named places: there is a Yokohama town
 * (横浜町) in Aomori, 643 km from Yokohama city (横浜市). The name kept is
 * OpenStreetMap's `name`, the official one with its suffix (東京都, 横浜市),
 * as the day-end names keep theirs (川越町). A town with no match is left
 * out and prints; the app then shows its English name alone.
 * OpenStreetMap data, ODbL: the plan page credits OpenStreetMap in Japan.
 */
import { readFileSync, writeFileSync } from "node:fs";
import Database from "better-sqlite3";

// 25 km: an atlas town's point is its centre as the atlas has it, which can
// sit km from OpenStreetMap's (Tokyo's atlas point is near Suginami, 10.3 km
// from OpenStreetMap's Tokyo point, the farthest of the five). Same-named
// towns in Japan are hundreds of km apart, far outside it.
const MATCH_KM = 25;

const [src, atlasPath] = process.argv.slice(2);
if (!src || !atlasPath) {
  console.error("usage: node scripts/build-towns-ja.mjs <japan-roadside.ndjson> <atlas.sqlite>");
  process.exit(1);
}
const fold = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]/g, "");
const km = (a, b, c, d) => {
  const r = Math.PI / 180;
  const h = Math.sin(((c - a) * r) / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(((d - b) * r) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
};

const db = new Database(atlasPath, { readonly: true });
const towns = db.prepare("SELECT id, name, lat, lng FROM cities WHERE country = 'Japan' ORDER BY id").all();
db.close();

const points = [];
for (const line of readFileSync(src, "utf8").split("\n")) {
  if (!line.includes('"place"')) continue;
  const e = JSON.parse(line);
  const t = e.tags ?? {};
  if (e.type !== "node" || !["city", "town", "village"].includes(t.place) || !t.name || !t["name:en"]) continue;
  points.push({ en: fold(t["name:en"]), ja: t.name.trim(), lat: e.lat, lng: e.lon });
}

const out = {};
for (const town of towns) {
  const want = fold(town.name);
  const best = points
    .filter((p) => p.en === want)
    .map((p) => ({ ...p, d: km(town.lat, town.lng, p.lat, p.lng) }))
    .sort((a, b) => a.d - b.d)[0];
  if (best && best.d <= MATCH_KM) {
    out[town.id] = best.ja;
    console.log(`${town.id}: ${best.ja} (${best.d.toFixed(1)} km)`);
  } else {
    console.log(`${town.id}: no match${best ? ` (nearest ${best.ja} at ${best.d.toFixed(0)} km)` : ""}`);
  }
}
const sorted = Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync("src/lib/atlas/towns-ja.json", JSON.stringify(sorted, null, 2) + "\n");
console.log(`wrote ${Object.keys(sorted).length} of ${towns.length} towns to src/lib/atlas/towns-ja.json`);
