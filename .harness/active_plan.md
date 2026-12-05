<!-- WARNING: .harness/hooks/pre-push greps this file for the current branch
     name and for lines beginning 'Cost:' and 'Weakest part:'. Renaming or
     removing those labels turns the pre-push gate into a no-op. -->

# Active plan — roadtripper

Branch: docs/u56-japan-plan

## Ship rule (written before the work)

John, 2026-12-05: "I'd like roadtripper to be useful in Japan as well." His
menu choices: central Honshu towns first, English plus Japanese names, tolls
later. This branch is the plan only: `gauntlet/specs/U56-japan.md`, the
BACKLOG Now entry and the handoff line. No code. Ship when the spec's facts
are checked against the data (they were, at f2de905: 5 Japanese towns, 413
places, 79 neighbourhoods, no Japan drive pairs, no Japan roadside stops, the
US-only search and day-end names, the 2.59 GB Japan extract).

Cost: none. One HEAD request to Geofabrik for the extract's size.

Weakest part: the town list and the cost figures are drafts: about 100 Gemini
calls and about 1,000 drive pairs are estimates from the Toledo recipe, not
measured, and the list is for John to change.
