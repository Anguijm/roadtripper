<!-- WARNING: .harness/hooks/pre-push greps this file for the current branch
     name and for lines beginning 'Cost:' and 'Weakest part:'. Renaming or
     removing those labels turns the pre-push gate into a no-op. -->

# Active plan — roadtripper

Branch: feat/u56-japan-names-2

## Ship rule (written before the work)

John's choice (2026-12-06, menu: "Second naming pass"): the tidy critic's
notes on Japan's romanized names. Temples read the Sino-Japanese way where
the dictionary does not know them; castles as "X Castle"; a misread town
name fixed at the start of any word; parking and service areas one way (PA,
SA); "Tokyo (東京都)" once. Goes live with a store publish (the romanized
names are a store column), so on John's word, as before.

## Done

- romanize-jp.py:
  - `temple`: the one or two kanji before 寺 or 院 read by their Sino reading,
    chosen from pykakasi's own list by shape (う/ん, then い, then く き つ
    ち, then one mora), when the dictionary does not know the temple whole
    (清水寺 Kiyomizu-dera stays) nor the name before it (長谷寺 Hase-ji);
    成勝寺 Josho-ji, 天昌寺 Tensho-ji, 昌泉院 Shosen-in;
  - castles: 城 at the end "Castle", 城址 and 城跡 "Castle Ruins", 城 before a
    castle's part (濠, 御殿, 本丸...) "Castle"; 城山 keeps its reading;
  - town names at the start of any word (木曽岬 after "；");
  - fix-ups 薬師 Yakushi, 菜の花 Nanohana, 弘法 Kobo; 院 joined "-in";
  - `--self-test`: the 29 readings the critics checked.
- japan-tidy.ts `latinPlain`: P.A., Parking Area as PA; S.A., Service Area as
  SA (a doubled period collapsed first).
- places.ts `withJapanese`: "Tokyo, Tokyo" said once.

## Mutation proofs (each restored and `cmp` same)

Against the romanizer's `--self-test` (29 readings): n1 temples left to
the dictionary, 26 of 29; n2 Sino readings unranked, 28; n3 known names read
the Sino way, 28; n4 castles as "Shiro", 28; n5 town names only at the start,
28; n6 院 not hyphenated, 28. Against the suite: n7 PA and SA as the map has
them, 1 failed; n8 periods collapsed after the PA rule, 1; n9 "Tokyo, Tokyo",
1.

n10 castles in town names, 30 of 32; n11 the slur kept, 31; n12 town names
not after kana, 31.

## Critic round 1 (fresh, blind, 390 px, the full first-day list): APPROVED

Day 1's 645 rows graded one by one: 571 sayable (88.5%, from 85.9%), 57 off
(8.8%), 15 broken (2.3%, from 3.4%), 2 store data. Taken before merge, from
its notes: the castle rule made castles of towns named for one (新城 "Shin
Castle", 安城 "An Castle"): a name holding a town ending in 城 keeps it
(Shinshiro, Anjo); "Okama", a slur, read Ogama; a town name after kana
(もっくる新城). Routed to the backlog: 大山 read two ways, nine names read
two ways, の glued to a word, Koen and Park mixed, a 91-character name,
"1 h / 8 min" split, the map's typos and its store data.

## Publish (John's tap "Publish now", 2026-12-06)

Checked before the upload against the live store (the 15:57 snapshot,
sha256 5bd824e8): every column but the romanized name identical for all
406,560 stops, and all 818,658 tags; 3,465 romanized names changed.
Uploaded 17:29:17 (sha256 d63bf8aa). Rollback: the live store kept on the
release as `roadside-japan-tidy-2026-12-06.sqlite`.

Cost: none. The screens replayed J4a's recorded route (live count 1).

Weakest part: the Sino reading is chosen by shape from the dictionary's list,
so a kanji with two Sino readings can take the wrong one (清観寺 reads
"Shinkan-ji"; it is Seikan-ji); the Japanese beside it stays the authority.
