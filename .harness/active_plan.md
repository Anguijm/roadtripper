<!-- WARNING: .harness/hooks/pre-push greps this file for the current branch
     name and for lines beginning 'Cost:' and 'Weakest part:'. Renaming or
     removing those labels turns the pre-push gate into a no-op. -->

# Active plan — roadtripper

Branch: feat/u56-j4b-japanese-town-names

## Ship rule (written before the work)

U56 J4b (`gauntlet/specs/U56-japan.md`). A town in Japan shows its Japanese
beside its English name wherever the town is the subject: its card on the
plan page, its heading on /today, and the car's town rows (`nameJa`, null
since J4a). A day that ends near a Japanese town names it with the Japanese
in brackets: "a night near Kawagoe, Mie (川越町)". The Japanese is marked
`lang="ja"`. Nothing changes for a US town or a US day. No paid call.

## Done

- `src/lib/atlas/towns-ja.json`, from `scripts/build-towns-ja.mjs`: each atlas
  town in Japan, OpenStreetMap's `place` point whose `name:en` matches,
  nearest within 25 km: 東京都 (10.3 km), 横浜市, 京都市, 大阪市, 福岡市
  (5 of 5). Not the registry's `vernacularName`, which the spec named: it
  is an epithet field ("京都" with "The Thousand-Year Capital"; Fukuoka's
  is 博多, an old district).
- `townNameJa(id)`, isomorphic; the car's town rows, the town card and the
  /today heading read it. /today credits OpenStreetMap when one shows.
- `Figures` sets each run of Japanese in a sentence in a `lang="ja"` span;
  a sentence with none renders exactly as before.
- Japan's day-end names read "Kawagoe, Mie (川越町)" (`withJapanese` in
  places.ts).
- "Yokohama " (a trailing space in Firestore, 1 of 304 towns) is trimmed
  where the atlas is read and in the export.
- docs/car-api.md: `nameJa` on town rows.

## Mutation proofs (full suite, each restored and `cmp` same)

1. `townNameJa` always null: 4 failed.
2. `Figures` without the lang spans: 2 failed.
3. Day-end names without the Japanese: 2 failed.
4. Atlas names untrimmed: 1 failed.
5. The car's town rows null: 1 failed.
6. The drawer card (the plan page's) without the Japanese: survived at
   first (the test rendered only the plain card); a drawer test added, then
   1 failed.
7. The plain card without the Japanese: 1 failed.
The /today heading's Japanese and credit: page.japan.ssr.test.tsx, with a
US control.

## Critic round 1 (2026-12-06, fresh, blind, 390 px): NOT APPROVED

Screens: dev server with the route stub replaying J4a's recorded Tokyo to
Kyoto route (0 live calls; the stub's count stays at 1), Maps blocked.
1. Every Along the way row "past Yokohama" for hundreds of km (rule 1; the
   backlog's "Past Toronto", U54). Fixed: `roadsideAnchorWithPlaces`
   (anchor.ts): in a trip town within 10 km, else in a listed town (the
   day-end list) within 10 km, else past the trip town within FAR_KM (40),
   else past the listed town within 40, else the distance alone. Now "8 km
   along, in Minato, Tokyo (港区)", "71 km along, in Odawara, Kanagawa
   (小田原市)", "258 km along, past Hamamatsu, Shizuoka (浜松市)". The rows
   mark the Japanese lang="ja" (`WithJapanese`).
2. "From Tokyo, 10 km from Tokyo." (rule 1). Fixed: `fromPhrase`
   (today/from-phrase.ts): the town's own name inside its own radius (25 km
   for a metro) stands alone, "From Tokyo."; beyond it, "a spot 40 km from
   Amarillo"; a typed name keeps its clause.
Notes routed: "44 min" set whole in mono on /today is pinned by U2's test
(page.ssr.test.tsx) against rule 2 as U3 later read it: backlog. "1 city
within 4 hours" counts atlas towns: backlog. Data notes (the Statue of
Liberty replica unnamed as one, a signboard's Japanese on a Fushimi Inari
row, four spellings of roadside station) are the store's, not this change.
A town is a point, not a boundary: Lake Ashi reads "in Susono" though most
of it is in Hakone.

Mutation proofs (full suite, each restored and `cmp` same):
8. The plan page on the old anchor: 1 failed.
9. No far limit: 5 failed.
10. Listed towns never "in": 2 failed.
11. The row without lang spans: 1 failed.
12. "From Tokyo, 10 km from Tokyo": 4 failed.

## Critic round 2 (fresh, blind, 390 px): APPROVED

No blocking findings. Measured: 16 px type, grey text 5.6:1 and up, the
buttons 44 px and the chips 48, no sideways scroll, 4 h plus 1 h 8 min is
the 5 h 8 min total. Notes routed: store data (Fushimi Inari three times,
one row a signboard; four spellings of roadside station, two with no
English; Toshogu spelled two ways; the Odaiba replica unnamed as one) and
atlas data ("1 city within 4 hours"; Yokohama's places have no Japanese)
are backlog items for John; the trip's own start and end (Tokyo, Kyoto) show
no Japanese, since they are the address search's names (backlog); two line
breaks ("1 h" from "8 min"; 土山 split) and "44 min" in mono predate J4b;
"in <town>" is the nearest town point (Lake Ashi "in Susono").


Cost: none. /today reads the atlas; the plan page replays the route the
J4a screens recorded.

Weakest part: the new anchor changes US rows too, and no US plan page
was screenshotted (a US route needs a paid Routes call). A US stop with
no trip town within 10 km now says the listed town it is in, if one is
within 10 km ("in Slaton" where it read "past Lubbock"); one more than
40 km past the last trip town says the listed town it is past, or only its
distance. Unit tests and the SSR test cover the rule, not a US screen. Also, day headings get longer in Japan ("Day 1 · Tokyo to
near Kawagoe, Mie (川越町) · 4 h"), and the map's night label carries the
brackets without the lang mark (a map label is plain text).
