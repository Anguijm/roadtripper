<!-- WARNING: .harness/hooks/pre-push greps this file for the current branch
     name and for lines beginning 'Cost:' and 'Weakest part:'. Renaming or
     removing those labels turns the pre-push gate into a no-op. -->

# Active plan — roadtripper

Branch: feat/u56-j3-japan-drive-times

## Ship rule (written before the work)

U56 J3 (a and b). A straight-line estimate never crosses a sea, and each road region
gets its own pace, so Japan's pairs (J3b) cannot move a US figure. Found on
production 2026-12-06: `/api/today?hours=any` from Shizuoka listed Seoul as a
767-minute drive, then Shanghai, Taipei, Beijing and Kaohsiung. Ship when no
town across a sea is listed from Japan or the US, and every US figure is
unchanged. J3b, the Japanese pairs: John's yes through ops ("Yes, about
$0.13"), one Google matrix request of 25 elements, 2026-12-06 03:26 JST.

## Done

- `src/lib/atlas/road-regions.ts`: `north_america` (mainland US, Alaska,
  Canada, Mexico), `japan` (the four main islands; Hokkaido by ferry is kept
  in, since a box cannot split the Tsugaru Strait), `hawaii`; anything else
  none.
- `driveGraphPaceMinutesPerKm(region)`: the median of the region's own pairs,
  or the whole graph's while the region has none.
- `planToday` (between towns and past the graph), `towardAnswer` (the cone's
  towns; a destination id is still looked up in the whole atlas) and the
  /today page's deadline pace use the origin's region.
- `scripts/build-drive-graph.mjs` takes Japan's main islands beside the
  continental-US box (no effect until it is run in J3b).

- J3b: 16 Japanese pairs in the atlas (Tokyo, Yokohama, Osaka, Kyoto,
  Fukuoka; Tokyo to Fukuoka is past 650 km). Tokyo to Kyoto 347 min over
  454 km of road. 0 unroutable, 0 failed; the atlas's US calibration meta
  is unchanged. Japan's pace: 0.9651 min per straight km; North America's
  stays 0.7227.
- Five tests now name North America's pace where they meant it (api,
  toward, feasibility): with Japan's pairs the whole graph's median moved,
  and a US figure computed at it would have moved a minute. The app's US
  figures did not: they use the region's pace.

## Mutation proofs (each red, each restored and `cmp` same)

1. Between towns without the region filter: 1 failed (Shizuoka lists Seoul).
2. Past the graph without the region filter: 2 failed.
3. Hawaii in North America: 1 failed.
4. Between towns at the whole graph's pace: 3 failed (full suite, green
   before and after).
5. A region's pace counting pairs that leave the region: SURVIVES, and is
   equivalent on today's data: the graph holds no pair across regions
   (checked: 0), and the builder cannot make one (boxes an ocean apart,
   pairs within 650 km). Kept as a guard. An earlier run of 4 and 5 had
   shown "red" only because two unrelated tests were failing at the time;
   rerun on a green suite, these are the true results.

The toward list's filter has no test that a mutant would fail: its cone
already keeps cross-sea towns out (Shizuoka to Fukuoka via Seoul is 1,710 km
against a 937 km cone). It is there for a destination across a sea.

## Council round 1 (#190): CONDITIONAL, advisory; both applied

- A destination across a sea (the car in Japan, toward Seattle) now answers
  `unknown-destination`, "no road from here reaches Seattle: it is across the
  sea", the answer the car already handles; docs/car-api.md says so.
- The boxes say how they were chosen and how to tune them, and that Japan's
  box is the graph builder's.
- And one change of my own: an origin outside every known region (between
  Paris and Brussels) keeps its estimates as before, rather than losing
  them all. `crossesSea` is true only when both ends are in known, different
  regions.
- Mutation proofs: the cross-sea destination estimated: 1 failed; an unknown
  region losing its estimates: 1 failed. Each restored, `cmp` same.

## Live check after merge

`/api/today?hours=any&lat=34.97&lng=138.38` on production: only Japanese towns
(before: Seoul 767, Shanghai 1175, Taipei 1413, Beijing 1453, Kaohsiung 1609).

Cost: one Google Routes matrix request, 25 elements (about $0.13 by the
published rate; John's yes via ops).

Weakest part: the region boxes are boxes. Hokkaido is one region with Honshu
though a car needs a ferry, and Mexico's south and Central America share
North America's box. The per-region pace cannot be proved different from
the global one on today's data, and mutant 5 survives because no pair
crosses a region yet.
