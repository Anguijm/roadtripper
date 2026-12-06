<!-- WARNING: .harness/hooks/pre-push greps this file for the current branch
     name and for lines beginning 'Cost:' and 'Weakest part:'. Renaming or
     removing those labels turns the pre-push gate into a no-op. -->

# Active plan — roadtripper

Branch: feat/u56-car-today-nameja

## Ship rule (written before the work)

The car session's ask (2026-12-06), after J4b: since car app 0.2.12 a drive
with no destination is the normal case and uses plain /api/today, so a
driver in Japan saw no Japanese at all. Add `nameJa` (additive, v1) to
/api/today's town rows, to `here` on /api/today and /api/today/toward, and
to toward's `destination`; the same meaning as on toward's rows (the town's
official Japanese from OpenStreetMap, `townNameJa`; null outside Japan).
Not on /api/today/towns (the car's search is typed in Latin letters). No
screen changes, so no critic round; a live run after merge.

## Done

- `TodayApiTown.nameJa`, `TodayHere.nameJa` (both endpoints, through
  `hereOf`), `TowardDestination.nameJa` (null whenever `cityId` is null).
- docs/car-api.md: the example and a field note.
- Tests (towns-ja.test.ts, the real atlas): Tokyo Station's /api/today has
  here 東京都 and Yokohama 横浜市; Amarillo's has none; toward to a typed
  point by Kyoto has destination 京都市.

## Mutation proofs (full suite, each restored and `cmp` same)

1. /api/today's town rows without nameJa: 1 failed.
2. `here` without nameJa: 2 failed.
3. toward's destination without nameJa: 1 failed.

Cost: none.

Weakest part: the car reads these fields at once (0.2.15 shows a town row's
nameJa wherever it appears), so a wrong name shows in the car with no new
release; the names are the five J4b checked live.
