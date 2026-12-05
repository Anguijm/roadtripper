<!-- WARNING: .harness/hooks/pre-push greps this file for the current branch
     name and for lines beginning 'Cost:' and 'Weakest part:'. Renaming or
     removing those labels turns the pre-push gate into a no-op. -->

# Active plan — roadtripper

Branch: feat/u56-j1-japan-roadside

## Ship rule (written before the work)

U56 J1, code half (`gauntlet/specs/U56-japan.md`). The store learns Japan
without any US stop moving:
- Japan's kinds: roadside_station (道の駅), service_area (SA/PA), onsen,
  shrine, temple. Only for names written in Japanese.
- Names: a Japanese stop leads with its first Latin name (`name:en`,
  `name:ja-Latn`, `name:ja_rm`) and keeps the Japanese in a new `name_ja`.
  Every non-Japanese name is unchanged.
- Japanese institutions on Wikidata (schools, hospitals, post offices,
  police, town halls, offices) are not stops. US evidence: of about 21,000
  such US "well-known places", the model passed one.
- Every store build declares a region and removes only that region's unseen
  stops.
The data half (the build into the published store, the scores) follows in its
own PR, once this code is deployed, so the live site can read the new kinds.

## Done

- The extract's candidate rule takes `highway=services|rest_area`,
  `amenity=public_bath`, and heritage places of worship.
- `kindFromTags`, `namesFromTags`, `hasJapanese` (record.ts); `nameJa` on
  the stop schema, defaulting to null.
- `src/lib/roadside/regions.ts`; `--region` on `roadside:store`; the floor is
  counted within the region; outside stops are skipped; meta keys carry `:jp`.
- `name_ja` column, added to an old store by the writer.
- Words for the five kinds. `docs/roadside-store.md` has the Japan steps.
- Trial build into a copy of the store: 123,312 Japan stops written, 4
  outside the box skipped, 0 removed, all 328,391 US stops kept.

## Mutation proofs (each red, each restored and `cmp` same)

1. Removal not scoped to the region: 1 failed.
2. The US scope in SQL widened to everything: 2 failed.
3. No Japan kinds: 5 failed.
4. Japan kinds not gated on a Japanese name: 2 failed.
5. Foot baths counted as onsen: 1 failed.
6. No English name leading: 2 failed.
7. Japanese text accepted as a Latin name: 1 failed.
8. Institutions not refused: 1 failed.
9. No migration of an old store: 1 failed.
10. After the council (#187): `name:ja` taken outside Japan too: 1 failed.
11. `name:ja` never taken: 1 failed.

12. Round 2: Latin-named kinds via `name:ja` off: 1 failed; on outside Japan: 1 failed.
13. Round 2: `heritage=no` counted as heritage: 1 failed.

## Council round 2 (#187): BLOCK, advisory

- Applied: inside Japan, a Latin-named place is classed by its `name:ja`
  (a station, an onsen); `heritage=no|0` is not a listing (none in the data
  today).
- Declined: "fall back to name:en when name is missing". The extract only
  emits named elements (`candidate()` requires `name`), and
  `fromOsmElement` refuses a nameless one.

## Council round 1 (#187): BLOCK, advisory

- Applied: a Japanese place whose `name` is Latin takes its Japanese from
  `name:ja`, inside Japan only (573 in the extract), and the regex ranges are
  explained.
- Declined, with evidence:
  - "name_ja is dropped when read back": nothing reads it yet (grep finds
    `name_ja` only in record.ts and store-write.ts); J4 adds the read.
  - "describe hardcodes nameJa: null": the describe pass only runs
    `UPDATE ... SET short, extract, url, described_at`, so the in-memory
    field is never written.
  - The JAPAN_BOX comment: its doc comment already names the corners, and
    the regions tests pin them.

## No critic, no live run

Nothing on screen changes until the data PR publishes a store with Japan in
it; that PR carries the screenshots and the production check.

Cost: none. The Japan download (2.59 GB, deleted after) and the extract were
ops-approved (John's tap via ops, 2026-12-05 20:00).

Weakest part: the build script's region steps (the floor counted within the
region, skipping stops outside the box) are tested only by the trial build's
counts (4 skipped, 0 removed), not by a unit test, because the script runs
as a whole. And the SA/PA pattern is a name match: a Japanese place with
"SA" or "PA" in its name that is tagged highway=services would be called a
service area.
