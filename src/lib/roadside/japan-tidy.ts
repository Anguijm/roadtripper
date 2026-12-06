/**
 * Japan's stops, tidied where the store is read (U56, John's choice
 * 2026-12-06: "Tidy Japan's stops"; "Label them but also romanize the
 * name"). At read time, not in the store: the store keeps a stop's score only
 * while its name and kind are unchanged (store-write.ts), so rewriting either
 * there would clear the score and need a paid re-score. Nothing here touches a
 * stop outside Japan. Pure: a row in, the row to show (or null) out.
 *
 *   0. A kind word is not a name (`GENERIC_JA`): 展望台 alone is dropped.
 *   1. A signboard is not a stop: a name with 案内図 (guide map), 案内板 or
 *      説明板 (information board), 案内所 (information office), 掲示板
 *      (notice board) or 案内マップ. Four on the map in the 2026-12-06 store,
 *      one of them Fushimi Inari's "境内案内図", which took a row of the
 *      ten strongest. A bare マップ or 地図 is kept: オロマップ展望台 is an
 *      observatory named Oromap.
 *   2. A stop with only a Japanese name shows its romanized name
 *      (`name_romaji`, scripts/osm/romanize-jp.py) with the Japanese beside
 *      it, as a stop with an English name does. 9,048 of 13,317 on the map.
 *   3. A 道の駅 is a roadside station whatever kind the map gave it (221
 *      on the map were "notable", "viewpoint" and others), and its English
 *      name reads "Roadside Station X" (the map spells it six ways:
 *      Michi-no-Eki, Michinoeki, RoadStation, Road Station, Rest Area...).
 *   4. A full-width space in a Japanese name is an ordinary one, and the
 *      map's ";" between two names ("霧島市;横川健康温泉センター") a " / ".
 *   5. One row per place: per Wikidata item (`oneEachInJapan`) and per name
 *      within 500 m (`samePlaceOnceInJapan`).
 */
import { hasJapanese } from "./record";
import { inRegion } from "./regions";
import { haversineKm } from "@/lib/routing/polyline";

export interface TidyInput {
  name: string;
  nameJa: string | null;
  nameRomaji: string | null;
  kind: string;
  lat: number;
  lng: number;
}

export interface TidyOutput {
  name: string;
  nameJa: string | null;
  kind: string;
}

const SIGNBOARD = /案内図|案内板|説明板|案内所|掲示板|案内マップ/;

/**
 * A word for a kind of thing, standing where a name should be: 展望台
 * ("observatory", 71 on the map), 忠魂碑 and 慰霊碑 (war memorials), 記念碑
 * ("monument"), 名勝境界 (a scenic area's boundary stone), 足湯 ("footbath").
 * 313 of 13,317 on the 2026-12-06 map. A stop named only this is not named,
 * as U15 holds for "*" and "4" (survivors.ts `hasRealName`): a driver cannot
 * ask for it or find it on a sign. Kept when the map gives it an English name
 * that is a name ("Fushimi Inari Taisha" for its 本殿, the main hall).
 */
const GENERIC_JA = new Set([
  "展望台", "展望所", "展望広場", "展望デッキ", "展望塔", "展望の丘", "展望ベンチ", "展望", "見晴台", "見晴らし台", "見晴し台", "見晴らし場",
  "見晴らしの丘", "山頂広場", "パノラマ展望台", "記念碑", "慰霊碑", "慰霊塔", "忠魂碑", "名勝境界", "本殿", "足湯", "駐車場",
  "石碑", "句碑", "歌碑", "顕彰碑", "鳥居", "灯籠", "祠",
]);
const GENERIC_EN = /^(?:overlook(?:\s+spot)?|observatory|observation\s+(?:deck|platform|tower|point)|view\s?point|lookout|monument|memorial|foot\s?bath)$/i;
const STATION_JA = "道の駅";
// "Michi-no-Eki Kusatsu", "RoadStation Kakegawa", "Roadside Station X", "Michinoeki X".
const STATION_HEAD = /^(?:michi[\s-]?no[\s-]?eki|road\s?side\s?station|road\s?station)\b[\s:・-]*/i;
// "Ayama Rest Area", "Kusatsu Roadside Station", "X Michi-no-Eki".
const STATION_TAIL = /[\s-]*(?:rest\s?area|michi[\s-]?no[\s-]?eki|road\s?side\s?station|road\s?station)$/i;

// "乙女滝 (Otome Taki)": the Japanese, then a Latin reading in brackets, at the end.
const OWN_LATIN = /^(.*?)\s*[(（]\s*([A-Za-z][^()（）]*?)\s*[)）]\s*$/;

// The direction words of a parking or service area, as English signs say them.
const DIRECTION_JA: ReadonlyArray<readonly [string, string]> = [
  ["東行き", "Eastbound"], ["西行き", "Westbound"], ["北行き", "Northbound"], ["南行き", "Southbound"],
  ["上り", "Inbound"], ["下り", "Outbound"], ["内回り", "Inner Loop"], ["外回り", "Outer Loop"],
];
const DIRECTION_EN = /\b(?:inbound|outbound|(?:east|west|north|south)bound|inner loop|outer loop|nobori|kudari)\b/i;

/**
 * The English side as plain English: the map's full-width punctuation made
 * ASCII ("Kujaku 、 Shika" to "Kujaku, Shika"), a doubled period once
 * ("Ogsa P.A.." to "Ogsa P.A."), the first letter a capital ("shikinokaori
 * park"). Spelling the map got wrong ("Surugawa-numzu") is left: it is data.
 */
export function latinPlain(t: string): string {
  const s = t
    .replace(/\.{2,}/g, ".")
    // A parking or service area one way, as Japan's signs write it (PA, SA):
    // the map has "P.A.", "PA" and "Parking Area" (critic, 2026-12-06).
    .replace(/\bP\.\s?A\.?(?=\s|$|\))/g, "PA")
    .replace(/\bS\.\s?A\.?(?=\s|$|\))/g, "SA")
    .replace(/\bParking Area\b/g, "PA")
    .replace(/\bService Area\b/g, "SA")
    .replace(/\s*[、，]\s*/g, ", ")
    .replace(/\s*；\s*/g, "; ")
    .replace(/\s*＆\s*/g, " & ")
    .replace(/[･・]/g, " ")
    .replace(/[〜～]/g, "")
    .replace(/―/g, "-")
    .replace(/\.{2,}/g, ".")
    .replace(/\s{2,}/g, " ")
    .trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** The station's English as "Roadside Station X"; the name as it was when there is nothing left to name. */
export function stationName(latin: string): string {
  const rest = latin.replace(STATION_HEAD, "").replace(STATION_TAIL, "").trim();
  return rest ? `Roadside Station ${rest}` : latin;
}

export function tidyJapanStop(r: TidyInput): TidyOutput | null {
  if (!inRegion("jp", r.lat, r.lng)) return { name: r.name, nameJa: r.nameJa, kind: r.kind };
  if (SIGNBOARD.test(r.name) || (r.nameJa !== null && SIGNBOARD.test(r.nameJa))) return null;
  // A stop named in Japanese alone (no English of its own), and its Japanese.
  const japaneseOnly = r.nameJa === null && hasJapanese(r.name);
  const japanese = (r.nameJa ?? (japaneseOnly ? r.name : "")).replace(/\s/g, "");
  if (GENERIC_JA.has(japanese) && (japaneseOnly || GENERIC_EN.test(r.name.trim()))) return null;
  // One character (滝, "waterfall"; 池, "pond") is not a name either: U15's
  // two-character floor, which the Japanese met only until it was romanized.
  if (japaneseOnly && [...japanese].length < 2) return null;
  let name = r.name;
  let nameJa = r.nameJa;
  // A Japanese name carrying its Latin reading in brackets ("乙女滝 (Otome
  // Taki)"): the Latin is the name, and the Japanese side holds only Japanese,
  // since it is what the driver matches to a sign (critic, 2026-12-06).
  const own = OWN_LATIN.exec(nameJa ?? name);
  if (own && hasJapanese(own[1])) {
    if (nameJa === null) name = own[2];
    nameJa = own[1].trim();
  } else if (nameJa === null && hasJapanese(name) && r.nameRomaji) {
    nameJa = name;
    name = r.nameRomaji;
  }
  const plain = (t: string) => t.replace(/\u3000/g, " ").replace(/\s*;\s*/g, " / ");
  name = hasJapanese(name) ? plain(name) : latinPlain(plain(name));
  if (nameJa !== null) nameJa = plain(nameJa);
  // A parking or service area's direction, which the Japanese says and the
  // map's English often does not (26 of 52 on Tokyo to Kyoto's first day).
  const way = nameJa !== null ? DIRECTION_JA.find(([ja]) => nameJa!.includes(ja)) : undefined;
  if (way && !DIRECTION_EN.test(name)) name = `${name} (${way[1]})`;
  let kind = r.kind;
  if ((nameJa ?? name).includes(STATION_JA)) {
    kind = "roadside_station";
    if (!hasJapanese(name)) name = stationName(name);
  }
  return { name, nameJa, kind };
}

/**
 * One row per Wikidata item, in Japan: the strongest kept (150 items had two
 * or more rows on the map, 163 rows too many: Kabira Bay as "notable" and as
 * "attraction", Shuri Castle and its park). Rows with no item, and every row outside Japan, pass
 * through in their order.
 */
export function oneEachInJapan<T extends { lat: number; lng: number; p: number; wikidata: string | null }>(rows: readonly T[]): T[] {
  const best = new Map<string, T>();
  for (const r of rows) {
    if (!r.wikidata || !inRegion("jp", r.lat, r.lng)) continue;
    const had = best.get(r.wikidata);
    if (!had || r.p > had.p) best.set(r.wikidata, r);
  }
  return rows.filter((r) => !r.wikidata || !inRegion("jp", r.lat, r.lng) || best.get(r.wikidata) === r);
}

/**
 * How near, in metres, two rows of the same name are one place (Japan). 500
 * takes in a station mapped as a point and as its car park's outline (most
 * pairs in the 2026-12-06 store are 3 to 90 m apart), a shrine and its
 * sacred tree (62 m), the Toshogu and its treasure house (220 m), and stays
 * well inside a town, where two places of one name are kilometres apart.
 * Moves with it: `samePlaceOnceInJapan` alone. Check: its tests in
 * __tests__/japan-tidy.test.ts.
 */
export const SAME_PLACE_M = 500;

/** The grid's cell, in degrees: at Japan's latitudes 0.01 is 0.9 km or more each way, so a cell and its eight neighbours hold every row within SAME_PLACE_M. */
const CELL_DEG = 0.01;

// Digits kept, so "Gate 1" and "Gate 2" 100 m apart stay two places (council on #195).
const enKey = (name: string): string => (hasJapanese(name) ? "" : name.toLowerCase().replace(/[^a-z0-9]/g, ""));
const jaKey = (name: string, nameJa: string | null | undefined): string => (nameJa ?? (hasJapanese(name) ? name : "")).replace(/\s/g, "");

/**
 * One row per place in Japan (1,130 of the 13,317 on the 2026-12-06 map were a
 * second row of a place: Fushimi Inari as its shrine, its main hall and the
 * Thousand Torii; a station as a point and an outline). Strongest first, a row
 * is dropped when a kept row within SAME_PLACE_M has the same English name (4
 * letters or more), or a Japanese name that starts the same as its own (3
 * characters or more: 道の駅美郷 and 道の駅美郷 源義家像, the statue at the
 * station). Rows outside Japan pass through; order is kept.
 */
export function samePlaceOnceInJapan<T extends { name: string; nameJa?: string | null; lat: number; lng: number; p: number }>(rows: readonly T[]): T[] {
  const order = rows
    .map((_, i) => i)
    .filter((i) => inRegion("jp", rows[i].lat, rows[i].lng))
    .sort((a, b) => rows[b].p - rows[a].p);
  // A kept row answers to its own names and to every name it took in: the
  // same place is the same place twice over (Fushimi Inari's Thousand Torii,
  // named 伏見稲荷大社, takes in the romanized "Fushimi Inari Taisha", and so
  // the main hall named "Fushimi Inari Taisha" 本殿).
  const names = new Map<number, { en: Set<string>; ja: Set<string> }>();
  const cells = new Map<string, number[]>();
  const drop = new Set<number>();
  for (const i of order) {
    const r = rows[i];
    const en = enKey(r.name);
    const ja = jaKey(r.name, r.nameJa);
    const cx = Math.floor(r.lat / CELL_DEG);
    const cy = Math.floor(r.lng / CELL_DEG);
    let keeper: number | null = null;
    for (let dx = -1; dx <= 1 && keeper === null; dx++) {
      for (let dy = -1; dy <= 1 && keeper === null; dy++) {
        for (const k of cells.get(`${cx + dx},${cy + dy}`) ?? []) {
          if (haversineKm(rows[k], r) * 1000 > SAME_PLACE_M) continue;
          const kn = names.get(k)!;
          // 4 letters and 3 characters: under them a name is too short to say
          // two rows are one place ("Ike" and 池, a pond; "Taki" passes at 4,
          // since two "Taki" within 500 m are one waterfall mapped twice). The
          // Japanese match is by prefix, so it needs a floor of its own: under
          // 3 characters, 滝 would fold every waterfall within 500 m.
          const sameEn = en.length >= 4 && kn.en.has(en);
          const sameJa = ja.length >= 3 && [...kn.ja].some((o) => o.length >= 3 && (ja.startsWith(o) || o.startsWith(ja)));
          if (sameEn || sameJa) {
            keeper = k;
            break;
          }
        }
      }
    }
    if (keeper !== null) {
      drop.add(i);
      const kn = names.get(keeper)!;
      if (en) kn.en.add(en);
      if (ja) kn.ja.add(ja);
    } else {
      names.set(i, { en: new Set(en ? [en] : []), ja: new Set(ja ? [ja] : []) });
      const key = `${cx},${cy}`;
      const list = cells.get(key);
      if (list) list.push(i);
      else cells.set(key, [i]);
    }
  }
  return rows.filter((_, i) => !drop.has(i));
}
