<!-- WARNING: .harness/hooks/pre-push greps this file for the current branch
     name and for lines beginning 'Cost:' and 'Weakest part:'. Renaming or
     removing those labels turns the pre-push gate into a no-op. -->

# Active plan — roadtripper

Branch: feat/u56-j4-japan-search-names

## Ship rule (written before the work)

U56 J4a (`gauntlet/specs/U56-japan.md`). A person can type a Japanese start
or destination, and a roadside stop in Japan shows its English name with the
Japanese beside it (John's choice: English plus Japanese), on the card, in
the lists, on the map pin and in the car's toward rows. Nothing changes for
a US stop. Merges only with John's word on publishing the Japan store (ops'
term), so search and stops go live together. Town and day-end Japanese
names are J4b (they need the atlas re-export).

## Done

- The address search takes `["us", "jp"]`.
- `nameJa` on survivors (optional: older files have none), read from the
  store's `name_ja` where the column exists. The store live before U56 has
  none, so the read checks once per handle and selects NULL instead.
- The card's title: the English, the Japanese beneath it, quieter, `lang="ja"`;
  aria-label and the map pin's title "Ashitaka P.A. (愛鷹PA (下り))". List rows:
  the Japanese after the English.
- Car API (docs/car-api.md): `nameJa` on every toward row (stops in Japan;
  null elsewhere and on towns for now) and `reason` ("unknown-id" or
  "across-sea") on every `unknown-destination`, the car's ask. The car
  session has the exact fields.

## Mutation proofs (each red, each restored and `cmp` same)

1. `name_ja` never read: 1 failed.
2. `name_ja` read from an old store: 13 failed.
3. The card without the Japanese: 1 failed.
4. The wrong reason across the sea: 1 failed.

## Critic round 1 (2026-12-06, fresh, blind, 390 px): NOT APPROVED

Screens: dev server, Tokyo to Kyoto, the local store with Japan scored. Its
one Routes call (of John's 4, via ops) was recorded by a dev-only stub in
the scratchpad and replayed for every later load; the browser blocked the
Maps JavaScript load, so the map area is blank.
1. Yokohama, 44 min from Tokyo on a 4 h day, was "Closest to where today's
   4 h run out". Fixed: `nearDayEnd` (days.ts). The line shows only within
   PAST_CUT_KM (100 km) of the day's end. U31's one filled Stop here
   stays as pinned (its tests unchanged).
2. "near Kawagoe" read as Saitama's Kawagoe (both 川越). Fixed: Japan's
   day-end names carry the prefecture from GeoNames (cities1000 +
   admin1CodesASCII, CC BY): "Kawagoe, Mie", "Takayama, Gifu". 1,695 of
   1,742; 47 remote villages and islands have no GeoNames place within
   10 km and keep the bare name. The credit reads "OpenStreetMap
   contributors and GeoNames".
3. "Observation deck", "Bridge with river and cherry blossom view": names
   that are descriptions, with no Japanese. Fixed: in Japan a stop needs a
   Japanese name (its own or name:ja); 1,990 removed from the store, 223 of
   them passing.
Also: the describe pass takes `--min-p` (Japan was scored before it was
described), and 5,282 passing stops got English lines.

Mutation proofs (full suite, each red, each restored and `cmp` same):
5. Japan stops without a Japanese name kept: 1 failed.
6. Closest at any distance: 1 failed.
7. The sheet ignoring nearDayEnd: 1 failed (after adding the sheet test;
   before it, this mutant survived).
8. The credit without GeoNames: 1 failed.

## Critic round 2 (fresh, blind): APPROVED

Notes, routed: the night's town has no Japanese (J4b); "past Yokohama" 98 km
out (the far-anchor backlog item; J5's towns); only Yokohama fits on day 1
(J5); link tap targets unverifiable from a screenshot (older than U56).

## Publish (John's tap "Publish now", relayed by ops, 2026-12-06 11:44 JST)

Checks before the upload, against the live store downloaded and checked
against the committed sha256 (`899ecaa3…`):
- the new store's `PRAGMA quick_check`: ok;
- the US half: all 328,391 shared stops identical in every column, 0
  changed, 27,976 on the map before and after; the US mood tags identical
  (574,938 rows, same hash);
- 2 US-file rows gone: Russian Far East districts (an economic region and a
  military district) placed in the Bering Strait, scored 0.03, never shown;
  the Japan build re-placed them;
- 4,014 tags of 223 Japan stops the last Japan rebuild removed stay in the
  table; the app reads tags only by the ids of stops it holds, so they never
  show (a cleanup for the store build, backlog).

Rollback: the live store kept on the release as
`roadside-us-2026-10-06.sqlite` (docs/roadside-store.md, Deploy).

The council's one required item on #191 (why `nameJa` stops at 200) is a
comment in survivors.ts. Declined with evidence: whitespace-only `nameJa`
(namesFromTags trims both names and needs Japanese script; the store holds
0 blank, longest 56).

## Live run: after merge

The production check in a real browser: a Japanese address in the search,
and a toward answer from Tokyo with `nameJa` on its stops.

Cost: none in this PR. The screenshots used 1 Routes call of John's 4 (via
ops); the publish is a GitHub upload.

Weakest part: the store grows from 167 MB to about 212 MB on 512 MiB
instances; the US store ran there without trouble, and queries read only
the pages a corridor touches, but nothing has measured memory with Japan in.
