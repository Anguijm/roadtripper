import { describe, it, expect } from "vitest";
import Database from "better-sqlite3";
import { tidyJapanStop, oneEachInJapan, stationName, samePlaceOnceInJapan, SAME_PLACE_M, latinPlain } from "../japan-tidy";
import { survivorsInCone, survivorsAlongRoute } from "../store";

// U56, John's choices (2026-12-06): "Tidy Japan's stops", and for the stops
// with only a Japanese name, "Label them but also romanize the name".

const KYOTO = { lat: 34.967, lng: 135.773 };
const AMARILLO = { lat: 35.19, lng: -101.85 };
const row = (over: Partial<Parameters<typeof tidyJapanStop>[0]>) => ({ name: "X", nameJa: null, nameRomaji: null, kind: "notable", ...KYOTO, ...over });

describe("a stop in Japan, tidied as it is read", () => {
  it("drops a signboard: Fushimi Inari's grounds guide map", () => {
    expect(tidyJapanStop(row({ name: "Fushimi Inari Shrine", nameJa: "伏見稲荷大社 境内案内図" }))).toBeNull();
    expect(tidyJapanStop(row({ name: "加曽利貝塚 案内マップ" }))).toBeNull();
  });

  it("keeps a place whose name only has 'map' in it: オロマップ展望台 is an observatory", () => {
    expect(tidyJapanStop(row({ name: "オロマップ展望台", nameRomaji: "Oromappu Tenbodai", kind: "viewpoint" }))).toEqual({ name: "Oromappu Tenbodai", nameJa: "オロマップ展望台", kind: "viewpoint" });
  });

  it("drops a kind word standing for a name: 展望台 alone, 忠魂碑 alone, 'Overlook spot' 展望所", () => {
    expect(tidyJapanStop(row({ name: "展望台", nameRomaji: "Tenbodai", kind: "viewpoint" }))).toBeNull();
    expect(tidyJapanStop(row({ name: "忠魂碑", nameRomaji: "Chukonhi", kind: "historic" }))).toBeNull();
    expect(tidyJapanStop(row({ name: "Overlook spot", nameJa: "展望所", kind: "viewpoint" }))).toBeNull();
  });

  it("drops a one-character name, romanized or not: 滝 ('waterfall')", () => {
    expect(tidyJapanStop(row({ name: "滝", nameRomaji: "Taki", kind: "waterfall" }))).toBeNull();
  });

  it("keeps a kind word with a real English name, and a named observatory", () => {
    expect(tidyJapanStop(row({ name: "Fushimi Inari Taisha", nameJa: "本殿", kind: "shrine" }))).toEqual({ name: "Fushimi Inari Taisha", nameJa: "本殿", kind: "shrine" });
    expect(tidyJapanStop(row({ name: "あかやま展望台", nameRomaji: "Akayama Tenbodai", kind: "viewpoint" }))?.name).toBe("Akayama Tenbodai");
  });

  it("shows a Japanese-only name romanized, with the Japanese beside it", () => {
    expect(tidyJapanStop(row({ name: "白骨温泉", nameRomaji: "Shirahone Onsen", kind: "onsen" }))).toEqual({ name: "Shirahone Onsen", nameJa: "白骨温泉", kind: "onsen" });
  });

  it("leaves a Japanese-only name as it is when the store has no romanization", () => {
    expect(tidyJapanStop(row({ name: "白骨温泉", kind: "onsen" }))).toEqual({ name: "白骨温泉", nameJa: null, kind: "onsen" });
  });

  it("makes a 道の駅 a roadside station, named one way", () => {
    expect(tidyJapanStop(row({ name: "Ayama Rest Area", nameJa: "道の駅　あやま", kind: "notable" }))).toEqual({ name: "Roadside Station Ayama", nameJa: "道の駅 あやま", kind: "roadside_station" });
    expect(tidyJapanStop(row({ name: "道の駅草津", nameRomaji: "Roadside Station Kusatsu" }))).toEqual({ name: "Roadside Station Kusatsu", nameJa: "道の駅草津", kind: "roadside_station" });
  });

  it("reads the six spellings of a station as one", () => {
    for (const s of ["Michi-no-Eki Kakegawa", "Michinoeki Kakegawa", "RoadStation Kakegawa", "Road Station Kakegawa", "Roadside Station Kakegawa", "Kakegawa Rest Area", "Kakegawa Michi-no-Eki"]) {
      expect(stationName(s)).toBe("Roadside Station Kakegawa");
    }
    expect(stationName('Roadside Station Tenryū Sōtsu "Hanamomo-no-sato"')).toBe('Roadside Station Tenryū Sōtsu "Hanamomo-no-sato"');
  });

  it("touches nothing outside Japan, even a name with 案内所 or 道の駅 in it", () => {
    expect(tidyJapanStop(row({ ...AMARILLO, name: "案内所 Cafe", kind: "attraction" }))).toEqual({ name: "案内所 Cafe", nameJa: null, kind: "attraction" });
    expect(tidyJapanStop(row({ ...AMARILLO, name: "Rest Area 道の駅", kind: "notable" }))).toEqual({ name: "Rest Area 道の駅", nameJa: null, kind: "notable" });
  });
});

describe("the critic's formatting (2026-12-06)", () => {
  it("takes a Latin reading in brackets as the name, and keeps the Japanese side Japanese", () => {
    expect(tidyJapanStop(row({ name: "乙女滝 (Otome Taki)", nameRomaji: "Otome Taki", kind: "waterfall" }))).toEqual({ name: "Otome Taki", nameJa: "乙女滝", kind: "waterfall" });
    expect(tidyJapanStop(row({ name: "Boshi Taki", nameJa: "母子滝 (Hahako Taki)", kind: "waterfall" }))).toEqual({ name: "Boshi Taki", nameJa: "母子滝", kind: "waterfall" });
  });

  it("makes the English side plain: punctuation, a doubled period, a lower-case start", () => {
    expect(latinPlain("Kujaku 、 Shika")).toBe("Kujaku, Shika");
    expect(latinPlain("shikinokaori park")).toBe("Shikinokaori park");
    expect(latinPlain("Gorudenrando ； Kiso")).toBe("Gorudenrando; Kiso");
  });

  it("writes a parking or service area one way, PA and SA, as Japan's signs do", () => {
    expect(latinPlain("Ashitaka P.A.")).toBe("Ashitaka PA");
    expect(latinPlain("Ashitaka P.A. (Outbound)")).toBe("Ashitaka PA (Outbound)");
    expect(latinPlain("Ebina Parking Area")).toBe("Ebina PA");
    expect(latinPlain("Fujikawa Service Area")).toBe("Fujikawa SA");
    expect(latinPlain("Surugawan-numazu S.A.")).toBe("Surugawan-numazu SA");
    expect(latinPlain("Ashigara SA")).toBe("Ashigara SA");
    expect(latinPlain("Ogsa P.A..")).toBe("Ogsa PA");
  });

  it("does so to a stop's English as it is read, and leaves its Japanese punctuation alone", () => {
    expect(tidyJapanStop(row({ name: "Kujaku 、 Shika", nameJa: "クジャク、鹿", kind: "attraction" }))).toEqual({ name: "Kujaku, Shika", nameJa: "クジャク、鹿", kind: "attraction" });
  });

  it("says a parking area's direction in English when the Japanese does", () => {
    expect(tidyJapanStop(row({ name: "Ashitaka P.A.", nameJa: "愛鷹PA (下り)", kind: "service_area" }))?.name).toBe("Ashitaka PA (Outbound)");
    expect(tidyJapanStop(row({ name: "Oi PA (Eastbound)", nameJa: "大井PA (東行き)", kind: "service_area" }))?.name).toBe("Oi PA (Eastbound)");
  });
});

describe("a name the map gave two of", () => {
  it("reads 霧島市;横川健康温泉センター as two names with a slash", () => {
    expect(tidyJapanStop(row({ name: "Kirishima-shi; Yokokawa Kenko Onsen Senta", nameJa: "霧島市;横川健康温泉センター", kind: "onsen" }))).toEqual({
      name: "Kirishima-shi / Yokokawa Kenko Onsen Senta", nameJa: "霧島市 / 横川健康温泉センター", kind: "onsen",
    });
  });
});

describe("one row per place, in Japan", () => {
  // Fushimi Inari, as the 2026-12-06 store has it: the Thousand Torii named
  // 伏見稲荷大社, the shrine named only 伏見稲荷大社 (romanized), the main hall
  // named "Fushimi Inari Taisha" 本殿, all within 200 m.
  const at = (dLat: number) => ({ lat: 34.9671 + dLat, lng: 135.7727 });
  const fushimi = [
    { id: "torii", name: "Senbon Torii (Thousand Torii Gates)", nameJa: "伏見稲荷大社", ...at(0), p: 0.58 },
    { id: "shrine", name: "Fushimi Inari Taisha", nameJa: "伏見稲荷大社", ...at(0.0005), p: 0.57 },
    { id: "hall", name: "Fushimi Inari Taisha", nameJa: "本殿", ...at(0.001), p: 0.56 },
    { id: "kinkaku", name: "Kinkaku-ji", nameJa: "金閣寺", lat: 35.0394, lng: 135.7292, p: 0.6 },
  ];

  it("keeps Fushimi Inari once, the strongest, and a place 9 km off", () => {
    expect(samePlaceOnceInJapan(fushimi).map((r) => r.id)).toEqual(["torii", "kinkaku"]);
  });

  it("folds a statue at a station into the station: 道の駅美郷 源義家像", () => {
    const rows = [
      { id: "st", name: "Roadside Station Misato", nameJa: "道の駅美郷", ...at(0), p: 0.6 },
      { id: "statue", name: "Roadside Station Misato Minamoto no Yoshiie Zo", nameJa: "道の駅美郷 源義家像", ...at(0.0003), p: 0.5 },
    ];
    expect(samePlaceOnceInJapan(rows).map((r) => r.id)).toEqual(["st"]);
  });

  it("keeps two of one name farther apart than SAME_PLACE_M", () => {
    const metresNorth = (m: number) => ({ lat: 34.9671 + m / 111_195, lng: 135.7727 });
    const rows = [
      { id: "a", name: "Panorama Tenbodai", nameJa: "パノラマ展望台", ...metresNorth(0), p: 0.6 },
      { id: "b", name: "Panorama Tenbodai", nameJa: "パノラマ展望台", ...metresNorth(SAME_PLACE_M + 50), p: 0.5 },
      { id: "c", name: "Panorama Tenbodai", nameJa: "パノラマ展望台", ...metresNorth(SAME_PLACE_M - 50), p: 0.4 },
    ];
    expect(samePlaceOnceInJapan(rows).map((r) => r.id)).toEqual(["a", "b"]);
  });

  it("keeps two numbered places apart: Gate 1 and Gate 2, 100 m apart", () => {
    const rows = [
      { id: "a", name: "Gate 1", nameJa: null, ...at(0), p: 0.6 },
      { id: "b", name: "Gate 2", nameJa: null, ...at(0.0009), p: 0.5 },
    ];
    expect(samePlaceOnceInJapan(rows).map((r) => r.id)).toEqual(["a", "b"]);
  });

  it("does not match on a very short name: two 'Ike' (池) 100 m apart stay", () => {
    const rows = [
      { id: "a", name: "Ike", nameJa: "池", ...at(0), p: 0.6 },
      { id: "b", name: "Ike", nameJa: "池", ...at(0.0009), p: 0.5 },
    ];
    expect(samePlaceOnceInJapan(rows).map((r) => r.id)).toEqual(["a", "b"]);
  });

  it("touches nothing outside Japan", () => {
    const rows = [
      { id: "a", name: "Cadillac Ranch", nameJa: null, ...AMARILLO, p: 0.8 },
      { id: "b", name: "Cadillac Ranch", nameJa: null, ...AMARILLO, p: 0.7 },
    ];
    expect(samePlaceOnceInJapan(rows).map((r) => r.id)).toEqual(["a", "b"]);
  });
});

describe("one row per Wikidata item, in Japan", () => {
  it("keeps the strongest of Kabira Bay's two, and both rows of a US item", () => {
    const rows = [
      { id: "a", ...KYOTO, p: 0.6, wikidata: "Q1" },
      { id: "b", ...KYOTO, p: 0.8, wikidata: "Q1" },
      { id: "c", ...KYOTO, p: 0.5, wikidata: null },
      { id: "d", ...AMARILLO, p: 0.6, wikidata: "Q2" },
      { id: "e", ...AMARILLO, p: 0.7, wikidata: "Q2" },
    ];
    expect(oneEachInJapan(rows).map((r) => r.id)).toEqual(["b", "c", "d", "e"]);
  });
});

// The same rules through the store's two reads, the plan's and the car's,
// with and without the romanized column.
const SCHEMA = `CREATE TABLE roadside_stop (id TEXT PRIMARY KEY, name TEXT NOT NULL, name_ja TEXT, lat REAL NOT NULL, lng REAL NOT NULL, kind TEXT NOT NULL,
  detail TEXT, wikidata TEXT, wikipedia TEXT, short TEXT, extract TEXT, url TEXT, described_at TEXT, p REAL, scored_at TEXT)`;
const FROM = { lat: 35.3, lng: 136.0 };
const TO = { lat: 34.9, lng: 135.7 };

function store(withRomaji: boolean): Database.Database {
  const db = new Database(":memory:");
  db.exec(SCHEMA);
  if (withRomaji) db.exec("ALTER TABLE roadside_stop ADD COLUMN name_romaji TEXT");
  const ins = db.prepare("INSERT INTO roadside_stop (id, name, name_ja, lat, lng, kind, p, wikidata) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
  ins.run("osm:way:1", "Fushimi Inari Shrine", "伏見稲荷大社 境内案内図", 34.967, 135.773, "notable", 0.8, null);
  ins.run("osm:way:2", "白骨温泉", null, 35.1, 135.9, "onsen", 0.7, null);
  ins.run("osm:way:3", "Ayama Rest Area", "道の駅　あやま", 35.0, 135.8, "notable", 0.6, null);
  ins.run("osm:way:4", "Kabira Bay", null, 35.05, 135.85, "notable", 0.55, "Q9");
  ins.run("osm:way:5", "Kabira Bay", null, 35.05, 135.85, "attraction", 0.65, "Q9");
  // One onsen mapped twice, as a point and as its outline, 40 m apart, no Wikidata item.
  ins.run("osm:node:6", "Yumoto Onsen", "湯元温泉", 35.02, 135.82, "onsen", 0.62, null);
  ins.run("osm:way:7", "Yumoto Onsen", "湯元温泉", 35.0204, 135.82, "onsen", 0.58, null);
  if (withRomaji) db.prepare("UPDATE roadside_stop SET name_romaji = ? WHERE id = ?").run("Shirahone Onsen", "osm:way:2");
  return db;
}

describe("Japan's stops, tidied in the store's reads", () => {
  for (const [label, read] of [
    ["the car's cone", (db: Database.Database) => survivorsInCone(db, FROM, TO, 200)],
    ["the plan's corridor", (db: Database.Database) => survivorsAlongRoute(db, [FROM, TO], undefined, 60)],
  ] as const) {
    it(`drops the signboard, romanizes, makes the station one, and keeps one Kabira Bay and one onsen (${label})`, () => {
      const got = read(store(true));
      expect(got.map((s) => s.id).sort()).toEqual(["osm:node:6", "osm:way:2", "osm:way:3", "osm:way:5"]);
      expect(got.find((s) => s.id === "osm:way:2")).toMatchObject({ name: "Shirahone Onsen", nameJa: "白骨温泉" });
      expect(got.find((s) => s.id === "osm:way:3")).toMatchObject({ name: "Roadside Station Ayama", nameJa: "道の駅 あやま", kind: "roadside_station" });
    });
  }

  // Council on #195: fold only among the rows shown, after the tidy and the
  // exact test, or a place can vanish.
  it("keeps a place whose strongest row of its Wikidata item is a signboard the tidy drops", () => {
    const db = store(true);
    const ins = db.prepare("INSERT INTO roadside_stop (id, name, name_ja, lat, lng, kind, p, wikidata) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
    ins.run("osm:way:8", "Kasori Shell Mound", "加曽利貝塚 案内マップ", 35.03, 135.83, "historic", 0.9, "Q77");
    ins.run("osm:way:9", "Kasori Shell Mound", "加曽利貝塚", 35.031, 135.831, "historic", 0.6, "Q77");
    const got = survivorsInCone(db, FROM, TO, 200).map((s) => s.id);
    expect(got).toContain("osm:way:9");
    expect(got).not.toContain("osm:way:8");
  });

  it("keeps the row of a Wikidata item that is in the cone when a stronger one is in the box but not the cone", () => {
    const db = store(true);
    const ins = db.prepare("INSERT INTO roadside_stop (id, name, name_ja, lat, lng, kind, p, wikidata) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
    // The Nakasendo, one item over many segments: one beside the cone's line, one far off to its side.
    ins.run("osm:way:10", "Nakasendo", "中山道", 35.1, 135.88, "historic", 0.55, "Q88");
    ins.run("osm:way:11", "Nakasendo", "中山道", 34.6, 136.4, "historic", 0.9, "Q88");
    const got = survivorsInCone(db, FROM, TO, 200).map((s) => s.id);
    expect(got).toContain("osm:way:10");
  });

  it("reads a store with no name_romaji column, the Japanese-only name as it was", () => {
    const got = survivorsInCone(store(false), FROM, TO, 200);
    expect(got.find((s) => s.id === "osm:way:2")).toMatchObject({ name: "白骨温泉" });
    expect(got.find((s) => s.id === "osm:way:2")?.nameJa ?? null).toBeNull();
  });
});
