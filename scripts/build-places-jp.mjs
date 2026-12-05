/**
 * Build the list of Japanese towns that can name where a cut day ends
 * (U56 J2), from the Japan roadside extract (scripts/osm/extract-roadside.py
 * keeps every Wikidata-linked element, and Japan's municipalities are):
 *
 *   node scripts/build-places-jp.mjs data/osm/japan-roadside.ndjson
 *
 * Kept: `place=city|town|village`, Japan's municipalities (cities, towns
 * and villages: about 1,700). A ward, quarter, neighbourhood or hamlet is
 * not where a day ends, as GeoNames' sections (PPLX) are dropped for the
 * US. A point (node) is preferred; a boundary relation's centre is used only
 * where no point of the same Japanese name is within 15 km. Each needs a
 * Latin name (`name:en`, `name:ja-Latn`, `name:ja_rm`, as for roadside
 * stops). Written as [name, nameJa, lat, lng] rows, four decimals, sorted,
 * so a rebuild from the same extract is the same file. OpenStreetMap data,
 * ODbL: the plan page credits OpenStreetMap wherever these names show.
 */
import { readFileSync, writeFileSync } from "node:fs";

const src = process.argv[2];
if (!src) {
  console.error("usage: node scripts/build-places-jp.mjs <japan-roadside.ndjson>");
  process.exit(1);
}
const JAPANESE = /[぀-ヿ㐀-鿿]/;
const KINDS = new Set(["city", "town", "village"]);
const latinOf = (t) => ["name:en", "name:ja-Latn", "name:ja_rm"].map((k) => (t[k] ?? "").trim()).find((v) => v && !JAPANESE.test(v));
const km = (a, b) => {
  const r = Math.PI / 180, dLat = (b[0] - a[0]) * r, dLng = (b[1] - a[1]) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};

const nodes = [], relations = [];
for (const line of readFileSync(src, "utf8").split("\n")) {
  if (!line.trim()) continue;
  const e = JSON.parse(line);
  const t = e.tags ?? {};
  if (!KINDS.has(t.place)) continue;
  const ja = (t.name ?? "").trim();
  const name = latinOf(t);
  if (!ja || !JAPANESE.test(ja) || !name) continue;
  const lat = e.type === "node" ? e.lat : e.center?.lat;
  const lng = e.type === "node" ? e.lon : e.center?.lon;
  if (typeof lat !== "number" || typeof lng !== "number") continue;
  (e.type === "node" ? nodes : relations).push([name, ja, Number(lat.toFixed(4)), Number(lng.toFixed(4))]);
}
const rows = [...nodes];
let fromRelations = 0;
for (const r of relations) {
  if (nodes.some((n) => n[1] === r[1] && km([n[2], n[3]], [r[2], r[3]]) <= 15)) continue;
  rows.push(r);
  fromRelations++;
}
rows.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]) || a[2] - b[2]);
const out = "src/lib/plan/places-jp.json";
writeFileSync(out, "[\n" + rows.map((r) => JSON.stringify(r)).join(",\n") + "\n]\n");
console.log(`wrote ${rows.length} towns to ${out} (${nodes.length} points, ${fromRelations} boundary centres)`);
