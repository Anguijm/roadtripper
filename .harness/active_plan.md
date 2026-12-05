<!-- WARNING: .harness/hooks/pre-push greps this file for the current branch
     name and for lines beginning 'Cost:' and 'Weakest part:'. Renaming or
     removing those labels turns the pre-push gate into a no-op. -->

# Active plan — roadtripper

Branch: feat/u56-j1b-scorer

## Ship rule (written before the work)

U56 J1b. Japan's stops get scored by Jev through a scorer rebuilt in this
repo, to a line calibrated by a blind review, without any US stop or score
moving:
- The scorer (`scripts/jev/score_roadside.py`): check, score and tags modes;
  the key by path; a spend ledger and a hard $3.00 cap (ops' term, from
  John's "about $2 to $3"); 402 stops the run.
- Japan's calibration: p = Jev's answer - 0.06, raw kept in `p_raw`, meta
  `p_offset:jp`.
- More not-a-stop rules for Japanese names: routes (7,300), shops, cafes,
  cinemas, hotels.
The store is not published in this PR. Publishing waits for John's word
(ops' term).

## Evidence

- Jev check, 300 US stops: AUC 0.641 against September's pass/fail, 60.3%
  agreement against a 50% simplest guess ($0.0041).
- Japan sample, 2,000 central Honshu stops ($0.0270): 31% passed raw 0.45.
- Blind review, 120 of them (a fresh subagent, no scores shown): reviewer
  yes 22. Jev's AUC 0.889 against the reviewer. At raw 0.45, precision 35%
  and recall 90%; at raw 0.51, precision 74%, recall 60%, about 9.7% of Japan
  passing.
- Rebuild with the new rules: 80,159 Japan stops, 10,394 removed, US 328,391
  untouched.

## Mutation proofs (each red, each restored and `cmp` same)

1. Routes not refused: 1 failed.
2. Commerce not refused: 1 failed.
3. `p_raw` kept after the record changed: 1 failed.
4. No `p_raw` migration: 1 failed.

The scorer itself is a script run against a live paid API; its offset step
was checked by its own output ("applied the jp offset -0.06 to 1,805 rows
scored before it") and its cap by the ledger.

## No critic, no live run

No screen changes, and no store is published here.

Cost: Jev $0.0311 before the full run (check plus sample); the full run and
tags are capped at $3.00 in all and reported in the PR when done.

Weakest part: the 0.51 line rests on one reviewer's judgement of 120 stops,
22 of them yes, so precision and recall are rough (each about plus or minus
15 points). `p_raw` lets the line move later at no cost. And the scorer has
no unit tests: it is checked by its runs, the ledger and the store's counts.
