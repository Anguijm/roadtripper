<!-- WARNING: .harness/hooks/pre-push greps this file for the current branch
     name and for lines beginning 'Cost:' and 'Weakest part:'. Renaming or
     removing those labels turns the pre-push gate into a no-op. -->

# Active plan — roadtripper

Branch: feat/u56-j2-japan-day-ends

## Ship rule (written before the work)

U56 J2 (`gauntlet/specs/U56-japan.md`). A day that ends between towns in
Japan is named after a Japanese municipality ("near Takayama"), as a US day
is named from GeoNames, and the credit under the sheet says where the names
came from. No US day end, name or credit changes.

## Done

- `scripts/build-places-jp.mjs` builds `src/lib/plan/places-jp.json` from the
  Japan extract: `place=city|town|village` with a Latin and a Japanese name,
  points first, a boundary's centre only where no point of the same name is
  within 15 km. 1,742 towns (1,730 points, 12 centres). Rows are
  [name, nameJa, lat, lng]; the Japanese waits for J4 to show.
- `placesForRoute` reads both lists. `stateFor` (the car's US town list)
  still reads the US list alone.
- The credit reads "Town names from OpenStreetMap contributors" (linking
  openstreetmap.org/copyright, ODbL) when the road's towns are in Japan, and
  "GeoNames" otherwise.

## Mutation proofs (each red, each restored and `cmp` same)

1. `placesForRoute` reading the US list only: 1 failed.
2. The credit always GeoNames: 1 failed.

## No critic, no live run

A Japanese trip cannot be planned yet (the search takes Japan in J4), so no
screen a person can reach changes; the US credit is pinned unchanged by the
same test. J4 carries the critic round for Japan's screens.

Cost: none.

Weakest part: every city, town and village (Tokyo's 23 wards among them) is
a day-end name, but a big rural municipality (a "town" can be 500 square
kilometres) may be named after a centre 20 km off the road; the 25 km
on-road buffer is the US one, untested on Japan's roads until J4.
