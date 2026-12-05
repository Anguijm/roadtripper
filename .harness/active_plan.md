<!-- WARNING: .harness/hooks/pre-push greps this file for the current branch
     name and for lines beginning 'Cost:' and 'Weakest part:'. Renaming or
     removing those labels turns the pre-push gate into a no-op. -->

# Active plan — roadtripper

Branch: feat/u56-j3-japan-drive-times

## Ship rule (written before the work)

U56 J3a. A straight-line estimate never crosses a sea, and each road region
gets its own pace, so Japan's pairs (J3b) cannot move a US figure. Found on
production 2026-12-06: `/api/today?hours=any` from Shizuoka listed Seoul as a
767-minute drive, then Shanghai, Taipei, Beijing and Kaohsiung. Ship when no
town across a sea is listed from Japan or the US, and every US figure is
unchanged. J3b, the Japanese pairs (25 Google matrix elements), waits for
John's yes through ops.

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

## Mutation proofs (each red, each restored and `cmp` same)

1. Between towns without the region filter: 1 failed (Shizuoka lists Seoul).
2. Past the graph without the region filter: 2 failed.
3. Hawaii in North America: 1 failed.

The toward list's filter has no test that a mutant would fail: its cone
already keeps cross-sea towns out (Shizuoka to Fukuoka via Seoul is 1,710 km
against a 937 km cone). It is there for a destination across a sea.

## Live check after merge

`/api/today?hours=any&lat=34.97&lng=138.38` on production: only Japanese towns
(before: Seoul 767, Shanghai 1175, Taipei 1413, Beijing 1453, Kaohsiung 1609).

Cost: none in this PR.

Weakest part: the region boxes are boxes. Hokkaido is one region with Honshu
though a car needs a ferry, and Mexico's south and Central America share
North America's box. The per-region pace cannot be proved different from
the global one until Japan has pairs (J3b).
