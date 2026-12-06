import { describe, it, expect } from "vitest";
import Database from "better-sqlite3";
import { survivorsInCone, survivorsAlongRoute } from "../store";

// U56 J4a: a stop's Japanese name reaches the plan and the car, from a store
// with the `name_ja` column, and a store without it (the one live before U56)
// still reads, every `nameJa` null.

const SCHEMA = `CREATE TABLE roadside_stop (id TEXT PRIMARY KEY, name TEXT NOT NULL, lat REAL NOT NULL, lng REAL NOT NULL, kind TEXT NOT NULL,
  detail TEXT, wikidata TEXT, wikipedia TEXT, short TEXT, extract TEXT, url TEXT, described_at TEXT, p REAL, scored_at TEXT)`;
const FROM = { lat: 35.3, lng: 139.0 };
const TO = { lat: 35.0, lng: 138.4 };

function store(withNameJa: boolean): Database.Database {
  const db = new Database(":memory:");
  db.exec(SCHEMA);
  if (withNameJa) db.exec("ALTER TABLE roadside_stop ADD COLUMN name_ja TEXT");
  const cols = withNameJa ? "id, name, name_ja, lat, lng, kind, p" : "id, name, lat, lng, kind, p";
  const vals = withNameJa ? "?, ?, ?, ?, ?, ?, ?" : "?, ?, ?, ?, ?, ?";
  const ins = db.prepare(`INSERT INTO roadside_stop (${cols}) VALUES (${vals})`);
  const rows: Array<[string, string, string | null, number, number, string, number]> = [
    ["osm:way:1", "Ashitaka P.A.", "愛鷹PA (下り)", 35.15, 138.7, "service_area", 0.6],
    ["osm:way:2", "Cadillac Ranch", null, 35.1, 138.6, "attraction", 0.7],
  ];
  for (const [id, name, ja, lat, lng, kind, p] of rows) ins.run(...(withNameJa ? [id, name, ja, lat, lng, kind, p] : [id, name, lat, lng, kind, p]));
  return db;
}

describe("a stop's Japanese name, from the store to the plan and the car", () => {
  it("reads name_ja where the store has it", () => {
    const got = survivorsInCone(store(true), FROM, TO, 200);
    // The English says the direction the Japanese does (下り, outbound; the Japan tidy-up, 2026-12-06).
    expect(got.find((s) => s.id === "osm:way:1")).toMatchObject({ name: "Ashitaka P.A. (Outbound)", nameJa: "愛鷹PA (下り)", kind: "service_area" });
    expect(got.find((s) => s.id === "osm:way:2")?.nameJa ?? null).toBeNull();
    const along = survivorsAlongRoute(store(true), [FROM, TO]);
    expect(along.find((s) => s.id === "osm:way:1")?.nameJa).toBe("愛鷹PA (下り)");
  });

  it("still reads a store from before U56, with no name_ja column, every nameJa null", () => {
    const got = survivorsInCone(store(false), FROM, TO, 200);
    expect(got.map((s) => s.id).sort()).toEqual(["osm:way:1", "osm:way:2"]);
    expect(got.every((s) => (s.nameJa ?? null) === null)).toBe(true);
  });
});
