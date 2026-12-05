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

## Critic and live run: to do before merge

A 390 px critic round on a Japanese /plan (dev server, the local store with
Japan scored) needs Routes API calls: an ask to ops first. The production
check follows the store publish.

Cost: none yet; the screenshots' Routes calls go to ops.

Weakest part: no critic has seen the two-name card yet, and a long Japanese
name under a long English one may crowd a 390 px card.
