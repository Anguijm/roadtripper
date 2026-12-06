import { describe, it, expect } from "vitest";
import Database from "better-sqlite3";
import { fromOsmElement, hasJapanese, kindFromTags, namesFromTags, type OsmElement, type RoadsideStop } from "../record";
import { inRegion, regionWhere, storeRegionFrom, JAPAN_BOX } from "../regions";
import { storeWriter } from "../store-write";
import { roadsideKindWord } from "@/lib/plan/words";

// U56, Roadtripper in Japan. Every tag set below is a real one from the
// 2026-12-05 survey of Geofabrik's Japan extract (names and the tags that
// decide), unless it says it is a US control.

describe("Japan's own kinds", () => {
  it("takes a michi-no-eki mapped as a service area, and not the car park beside it", () => {
    expect(kindFromTags({ name: "道の駅 近つ飛鳥の里・太子", highway: "services", wikidata: "Q11641518" })).toBe("roadside_station");
    expect(kindFromTags({ name: "道の駅 香南楽湯", highway: "rest_area" })).toBe("roadside_station");
    expect(kindFromTags({ name: "道の駅はなわ", amenity: "parking" })).toBeNull();
  });

  it("takes an expressway service or parking area by its name", () => {
    expect(kindFromTags({ name: "愛鷹PA (下り)", "name:en": "Ashitaka P.A.", highway: "services" })).toBe("service_area");
    expect(kindFromTags({ name: "川口PA (上り)", highway: "rest_area", wikidata: "Q11055037" })).toBe("service_area");
    expect(kindFromTags({ name: "談合坂サービスエリア", highway: "services" })).toBe("service_area");
  });

  it("never makes a US rest area or service plaza a stop (US control)", () => {
    expect(kindFromTags({ name: "Sideling Hill Service Plaza (PA Turnpike)", highway: "services" })).toBeNull();
    expect(kindFromTags({ name: "I-40 Rest Area", highway: "rest_area" })).toBeNull();
  });

  it("takes an onsen by its bath type or 温泉 in the name, and not a foot bath or a plain bathhouse", () => {
    expect(kindFromTags({ name: "河原湯", amenity: "public_bath", "bath:type": "onsen" })).toBe("onsen");
    expect(kindFromTags({ name: "草津温泉 大滝乃湯", amenity: "public_bath" })).toBe("onsen");
    expect(kindFromTags({ name: "鹿児島空港 天然温泉足湯おやっとさぁ", amenity: "public_bath", "bath:type": "foot_bath" })).toBeNull();
    expect(kindFromTags({ name: "梅開湯", amenity: "public_bath" })).toBeNull();
    // A US hot spring keeps whatever it was before U56: nothing (US control).
    expect(kindFromTags({ name: "Buckstaff Bathhouse", amenity: "public_bath", "bath:type": "hot_spring" })).toBeNull();
  });

  it("takes a shrine or temple with a Wikidata item or a heritage listing, and not the other fifty thousand", () => {
    expect(kindFromTags({ name: "烏森神社", "name:en": "Karasumori Shrine", amenity: "place_of_worship", religion: "shinto", wikidata: "Q11567255" })).toBe("shrine");
    expect(kindFromTags({ name: "善光寺", amenity: "place_of_worship", religion: "buddhist", heritage: "1" })).toBe("temple");
    expect(kindFromTags({ name: "上川神社(頓宮)", amenity: "place_of_worship", religion: "shinto" })).toBeNull();
    // A temple tagged only historic=monument stays the historic place it was.
    expect(kindFromTags({ name: "観音堂", amenity: "place_of_worship", religion: "buddhist", historic: "monument" })).toBe("historic");
  });

  it("refuses a Japanese school, post office or police box on Wikidata, and keeps a US one for the model to judge", () => {
    expect(kindFromTags({ name: "東京都立日比谷高等学校", amenity: "school", wikidata: "Q11475245" })).toBeNull();
    expect(kindFromTags({ name: "高山郵便局", amenity: "post_office", wikidata: "Q1" })).toBeNull();
    expect(kindFromTags({ name: "国土地理院", office: "government", wikidata: "Q2" })).toBeNull();
    expect(kindFromTags({ name: "金沢21世紀美術館の売店", shop: "gift", wikidata: "Q3" })).toBeNull();
    expect(kindFromTags({ name: "スターバックス 二寧坂ヤサカ茶屋店", amenity: "cafe", wikidata: "Q8" })).toBeNull();
    expect(kindFromTags({ name: "ホテルニューオータニ", tourism: "hotel", wikidata: "Q9" })).toBeNull();
    expect(kindFromTags({ name: "かに道楽 道頓堀本店", amenity: "restaurant", wikidata: "Q10" })).toBe("notable");
    expect(kindFromTags({ name: "Amarillo Starbucks", amenity: "cafe", wikidata: "Q11" })).toBe("notable");
    expect(kindFromTags({ name: "Amarillo High School", amenity: "school", wikidata: "Q4" })).toBe("notable");
  });

  it("refuses a Japanese road, rail or bus route on Wikidata, and keeps a US one for the model (US control)", () => {
    expect(kindFromTags({ name: "神奈川県道76号", type: "route", route: "road", wikidata: "Q5" })).toBeNull();
    expect(kindFromTags({ name: "JR中央本線", type: "route_master", wikidata: "Q6" })).toBeNull();
    expect(kindFromTags({ name: "Route 66", type: "route", route: "road", wikidata: "Q7" })).toBe("notable");
  });

  it("inside Japan, knows a Latin-named station or onsen by its name:ja; outside Japan it does not", () => {
    const station = { name: "Michi-no-Eki Kawaba", "name:ja": "道の駅 川場田園プラザ", highway: "services" };
    expect(kindFromTags(station, true)).toBe("roadside_station");
    expect(kindFromTags(station, false)).toBeNull();
    const at = (lat: number, lon: number): OsmElement => ({ type: "node", id: 2, lat, lon, tags: { name: "Kusatsu Onsen Otakinoyu", "name:ja": "草津温泉 大滝乃湯", amenity: "public_bath" } });
    expect(fromOsmElement(at(36.62, 138.59))).toMatchObject({ kind: "onsen", nameJa: "草津温泉 大滝乃湯" });
    expect(fromOsmElement(at(34.5, -93.05))).toBeNull();
  });

  it("does not take heritage=no as a heritage listing", () => {
    expect(kindFromTags({ name: "上川神社", amenity: "place_of_worship", religion: "shinto", heritage: "no" })).toBeNull();
    expect(kindFromTags({ name: "上川神社", amenity: "place_of_worship", religion: "shinto", heritage: "2" })).toBe("shrine");
  });

  it("has a word for every new kind", () => {
    expect(["roadside_station", "service_area", "onsen", "shrine", "temple"].map(roadsideKindWord)).toEqual(["Roadside station", "Service area", "Onsen", "Shrine", "Temple"]);
  });
});

describe("names in English with the Japanese beside them", () => {
  it("leads with the first Latin name and keeps the Japanese", () => {
    expect(namesFromTags({ name: "烏森神社", "name:en": "Karasumori Shrine" })).toEqual({ name: "Karasumori Shrine", nameJa: "烏森神社" });
    expect(namesFromTags({ name: "高山", "name:ja-Latn": "Takayama" })).toEqual({ name: "Takayama", nameJa: "高山" });
    expect(namesFromTags({ name: "高山", "name:ja_rm": "Takayama" })).toEqual({ name: "Takayama", nameJa: "高山" });
  });

  it("skips a 'Latin' name that is really Japanese, and stands the Japanese alone when there is no Latin one", () => {
    expect(namesFromTags({ name: "梅開湯", "name:en": "梅開湯" })).toEqual({ name: "梅開湯", nameJa: null });
    expect(namesFromTags({ name: "道の駅はなわ" })).toEqual({ name: "道の駅はなわ", nameJa: null });
  });

  it("inside Japan, keeps a Latin name and takes the Japanese from name:ja; outside Japan, ignores name:ja", () => {
    const tags = { name: "Michi-no-Eki Kawaba", "name:ja": "道の駅 川場田園プラザ", highway: "services" };
    expect(namesFromTags(tags, true)).toEqual({ name: "Michi-no-Eki Kawaba", nameJa: "道の駅 川場田園プラザ" });
    expect(namesFromTags(tags, false)).toEqual({ name: "Michi-no-Eki Kawaba", nameJa: null });
    const at = (lat: number, lon: number): OsmElement => ({ type: "node", id: 1, lat, lon, tags: { name: "Little Tokyo", "name:ja": "リトル・トーキョー", tourism: "attraction" } });
    expect(fromOsmElement(at(34.05, -118.24))).toMatchObject({ name: "Little Tokyo", nameJa: null });
    expect(fromOsmElement(at(35.68, 139.76))).toMatchObject({ name: "Little Tokyo", nameJa: "リトル・トーキョー" });
  });

  it("leaves every non-Japanese name exactly as it was (US control)", () => {
    expect(namesFromTags({ name: "Cadillac Ranch", "name:en": "Something Else" })).toEqual({ name: "Cadillac Ranch", nameJa: null });
    expect(hasJapanese("Montréal")).toBe(false);
  });

  it("refuses a stop in Japan with no Japanese name at all, and keeps one outside Japan (US control)", () => {
    const at = (lat: number, lon: number): OsmElement => ({ type: "node", id: 3, lat, lon, tags: { name: "Lookout point", tourism: "viewpoint" } });
    expect(fromOsmElement(at(35.36, 138.73))).toBeNull();
    expect(fromOsmElement(at(36.1, -112.1))).toMatchObject({ name: "Lookout point", kind: "viewpoint" });
  });

  it("carries both names into the stop record", () => {
    const el: OsmElement = {
      type: "way", id: 7, center: { lat: 35.1, lon: 138.8 },
      tags: { name: "愛鷹PA (下り)", "name:en": "Ashitaka P.A.", highway: "services" },
    };
    expect(fromOsmElement(el)).toMatchObject({ id: "osm:way:7", name: "Ashitaka P.A.", nameJa: "愛鷹PA (下り)", kind: "service_area" });
  });
});

describe("store regions", () => {
  it("puts Japan's corners in Japan and the US, Guam and Hawaii outside it", () => {
    expect(inRegion("jp", 24.45, 122.93)).toBe(true); // Yonaguni
    expect(inRegion("jp", 45.52, 141.94)).toBe(true); // Cape Soya
    expect(inRegion("jp", 24.29, 153.98)).toBe(true); // Minami-Torishima
    expect(inRegion("us", 13.44, 144.79)).toBe(true); // Guam
    expect(inRegion("us", 20.55, 144.9)).toBe(true); // Farallon de Pajaros, the Marianas' north end
    expect(inRegion("us", 21.31, -157.86)).toBe(true); // Honolulu
    expect(inRegion("jp", 35.19, -101.99)).toBe(false);
  });

  it("says the same thing in SQL as in code, at the box's edges too", () => {
    const db = new Database(":memory:");
    const pts: Array<[number, number]> = [
      [JAPAN_BOX.minLat, JAPAN_BOX.minLng], [JAPAN_BOX.maxLat, JAPAN_BOX.maxLng], [JAPAN_BOX.minLat - 0.01, 130],
      [35, JAPAN_BOX.maxLng + 0.01], [35.68, 139.65], [40.7, -74], [13.44, 144.79],
    ];
    for (const region of ["us", "jp"] as const) {
      for (const [lat, lng] of pts) {
        const sql = db.prepare(`SELECT ${regionWhere(region)} AS r FROM (SELECT ? AS lat, ? AS lng)`).get(lat, lng) as { r: number };
        expect([region, lat, lng, sql.r === 1]).toEqual([region, lat, lng, inRegion(region, lat, lng)]);
      }
    }
  });

  it("reads only us or jp from the command line", () => {
    expect(storeRegionFrom("jp")).toBe("jp");
    expect(storeRegionFrom("us")).toBe("us");
    expect(storeRegionFrom("JP")).toBeNull();
    expect(storeRegionFrom(undefined)).toBeNull();
  });
});

describe("one region's build never removes another's stops", () => {
  const stop = (id: string, lat: number, lng: number, extra: Partial<RoadsideStop> = {}): RoadsideStop => ({
    id, name: `Stop ${id}`, nameJa: null, lat, lng, kind: "attraction", source: "osm", reason: null, detail: null, wikidata: null, wikipedia: null, ...extra,
  });
  const ids = (db: Database.Database) => (db.prepare("SELECT id FROM roadside_stop ORDER BY id").all() as Array<{ id: string }>).map((r) => r.id);

  it("a Japan build removes only Japanese stops it did not see, and a US build only US ones", () => {
    const db = new Database(":memory:");
    let w = storeWriter(db);
    w.write([stop("us-a", 35, -101), stop("us-b", 36, -102), stop("jp-a", 35.6, 139.7), stop("jp-gone", 36.1, 137.2)]);
    w = storeWriter(db);
    w.write([stop("jp-a", 35.6, 139.7)]);
    expect(w.removeUnseen(1, "jp")).toBe(1);
    expect(ids(db)).toEqual(["jp-a", "us-a", "us-b"]);
    w = storeWriter(db);
    w.write([stop("us-a", 35, -101)]);
    expect(w.removeUnseen(1, "us")).toBe(1);
    expect(ids(db)).toEqual(["jp-a", "us-a"]);
  });

  it("keeps the raw answer with the score while the record is unchanged, and clears both when it changes", () => {
    const db = new Database(":memory:");
    let w = storeWriter(db);
    w.write([stop("jp", 35.1, 138.8, { name: "Ashitaka P.A.", kind: "service_area" })]);
    db.prepare("UPDATE roadside_stop SET p = 0.5, p_raw = 0.56 WHERE id = 'jp'").run();
    w = storeWriter(db);
    w.write([stop("jp", 35.1, 138.8, { name: "Ashitaka P.A.", kind: "service_area" })]);
    expect(db.prepare("SELECT p, p_raw FROM roadside_stop WHERE id = 'jp'").get()).toEqual({ p: 0.5, p_raw: 0.56 });
    w = storeWriter(db);
    w.write([stop("jp", 35.1, 138.8, { name: "Ashitaka Parking Area", kind: "service_area" })]);
    expect(db.prepare("SELECT p, p_raw FROM roadside_stop WHERE id = 'jp'").get()).toEqual({ p: null, p_raw: null });
  });

  it("writes the Japanese name, and adds its column to a store built before U56 without touching a row", () => {
    const db = new Database(":memory:");
    db.exec(`CREATE TABLE roadside_stop (id TEXT PRIMARY KEY, name TEXT NOT NULL, lat REAL NOT NULL, lng REAL NOT NULL, kind TEXT NOT NULL,
      detail TEXT, wikidata TEXT, wikipedia TEXT, short TEXT, extract TEXT, url TEXT, described_at TEXT, p REAL, scored_at TEXT);
      INSERT INTO roadside_stop (id, name, lat, lng, kind, p, extract) VALUES ('old', 'Cadillac Ranch', 35.19, -101.99, 'attraction', 0.9, 'Ten Cadillacs.');`);
    const w = storeWriter(db);
    w.write([stop("jp", 35.1, 138.8, { name: "Ashitaka P.A.", nameJa: "愛鷹PA (下り)", kind: "service_area" })]);
    expect(db.prepare("SELECT name, name_ja FROM roadside_stop WHERE id = 'jp'").get()).toEqual({ name: "Ashitaka P.A.", name_ja: "愛鷹PA (下り)" });
    expect(db.prepare("SELECT name, name_ja, p, p_raw, extract FROM roadside_stop WHERE id = 'old'").get()).toEqual({ name: "Cadillac Ranch", name_ja: null, p: 0.9, p_raw: null, extract: "Ten Cadillacs." });
  });
});
