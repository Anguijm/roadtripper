<!-- WARNING: .harness/hooks/pre-push greps this file for the current branch
     name and for lines beginning 'Cost:' and 'Weakest part:'. Renaming or
     removing those labels turns the pre-push gate into a no-op. -->

# Active plan — roadtripper

Branch: feat/u56-japan-tidy

## Ship rule (written before the work)

John's choices (2026-12-06, menus): "Tidy Japan's stops"; for the 9,048 of
13,317 Japan stops on the map with only a Japanese name, "Label them but
also romanize the name"; pykakasi 2.3.0 downloaded for it ("Yes, install
it"). Nothing changes outside Japan. Goes live only with John's word on
publishing the store (the romanized names are a store column), as last time.

## Done

- `scripts/osm/romanize-jp.py` (offline, pykakasi in ~/.venvs/roadtripper-romaji):
  `name_romaji` and `romaji_from` for every Japan stop named in Japanese
  alone (55,015 of 55,017; on the map 9,048: 67 from OpenStreetMap's own
  kana reading, 89 kana names, 8,892 the dictionary's reading). Road-sign
  style: "Kiyomizu-dera", "Shirahone Onsen", "Roadside Station Kusatsu".
  A column of its own, so no score is cleared (store-write.ts keeps p only
  while name and kind are unchanged).
- `src/lib/roadside/japan-tidy.ts`, applied where the store is read (the
  plan's corridor and the car's cone), Japan only:
  - a kind word as the whole name is not a name (313 on the map: 展望台,
    忠魂碑, 記念碑...), nor one character (滝): U15's rule, in Japanese;
  - 4 signboards dropped (Fushimi Inari's 境内案内図);
  - a Japanese-only name shows romanized, the Japanese beside it;
  - every 道の駅 a roadside station (221 were other kinds), named
    "Roadside Station X" (six spellings on the map);
  - full-width spaces and ";" between two names made plain;
  - one row per Wikidata item (163 rows) and per name within 500 m
    (about 1,100 rows: a station as point and outline, Fushimi Inari three
    ways), names carried to the row kept.
- `placeNameKey` (days.ts) keeps kana and kanji. A bug since J1: every
  Japanese-only name was the same empty key and a day's list kept one, so
  about 600 stops on Tokyo to Kyoto were hidden; romanizing showed it.
- docs/roadside-store.md: the romanize step and the read-time tidy.

## Mutation proofs (full suite, each restored and `cmp` same)

t1 signboards kept: 3 failed. t2 no romanized name: 6. t3 station kind
kept: 3. t4 station English as it was: 4. t5 no Wikidata fold: 1. t6 no
same-place fold: 3. t7 names not carried to the keeper: 1. t8 kind words
kept: 1. t9 one-character names kept: 1. t10 the name key without kana and
kanji: 1. t11 the car's cone without the same-place fold: survived at
first; a test with an onsen mapped twice added, then 1. t12 semicolons
kept: 1.

t13 the Latin in brackets left in the Japanese: 1. t14 the English side
not made plain: survived (the test called latinPlain alone); a test through
the tidy added, then 1. t15 no direction in English: 2.

## Critic round 1 (fresh, blind, 390 px, the full first-day list): NOT APPROVED

The two screens a driver sees first passed; the 631-row list had about 10%
broken names (78% sayable, 12% off), in repeating patterns. Fixed:
- everyday words read a character at a time: a fix-up table in kana (見える,
  不動尊, 大権現, 大本山, 関跡, ふ頭, 群生地, 戦没者, 芦ノ湖, 彼岸花);
- an ending glued to the name before it (西郷山公園 as 山公 + 園, 東温泉 as
  東温 + 泉): read again with the ending as its Latin word;
- a lone 園 is "-en" (Kachoen), a lone 宿 "-juku" (Yui-juku), ヶ alone "ga"
  (茅ヶ崎 left to the dictionary, Chigasaki);
- a town the dictionary misreads at a name's start takes the day-end list's
  English (山北 Yamakita, 木曽岬 Kisosaki; 194 such towns), never cutting an
  ending (東温泉 is an onsen, not the city of Toon);
- direction words in English (Inbound, Outbound, Eastbound...), also added
  to a map English name that lacks them (26 parking areas);
- common loanword tails translated (Museum, Garden, Service Area...); a
  loanword's long vowel kept (ハート "Haato", not "Hato");
- a Latin reading in brackets is the name, and the Japanese side holds only
  Japanese; full-width punctuation plain; a lower-case start capitalized.
Every example the critic listed reads right in the round-2 list.
Notes routed (store data, backlog): which places the map holds through
central Tokyo, town points (Komae for Kawasaki), the English and Japanese
naming different things (Ueno Zoo beside 上野公園), the map's typos.

## Critic round 2 (fresh, blind): APPROVED

No rule broken; the default screens clean (19 of 20 names sayable; Senbon
Torii beside 伏見稲荷大社 is the map's naming). Day 1's 645 rows, graded
one by one: 554 sayable (85.9%), 69 off (10.7%), 22 broken (3.4%, from
about 10% in round 1); the Japanese right on every row. Notes routed to the
backlog: temple names read the native way (常勝寺 "Sei Kachi-ji"); 城 as
"Shiro" where the list says "Odawara Castle"; a town misread mid-name
(木曽岬 after a ";"); PA, P.A. and Parking Area three ways; "in Tokyo,
Tokyo"; and the store's data (duplicates, town points, typos).

## Publish (John's tap "Publish now", 2026-12-06)

Checked before the upload against the live store (the 11:50 snapshot,
sha256 ca11ba13): all 406,560 stops identical in every old column, all
818,658 tags identical; new are `name_romaji` and `romaji_from` (55,015
rows, all in Japan) and the meta key `romanized:jp`. Uploaded 15:57:52
(sha256 5bd824e8, 214 MB). Rollback: the live store kept on the release as
`roadside-japan-2026-12-06.sqlite`.

Cost: none in money. 0 Routes calls (the screens replayed J4a's recording).

Weakest part: 8,892 of the map's romanized names are a dictionary's
reading of kanji, and some are wrong for unusual place names (清水寺 read
right as Kiyomizu-dera; 前勢岳 read as "Mae Seidake"); the Japanese beside
each is the authority. And Japan's lists grow: Tokyo to Kyoto's first day
goes from 244 places to 631, since the hidden ones now show.
