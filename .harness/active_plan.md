<!-- WARNING: .harness/hooks/pre-push greps this file for the current branch
     name and for lines beginning 'Cost:' and 'Weakest part:'. Renaming or
     removing those labels turns the pre-push gate into a no-op. -->

# Active plan — roadtripper

Branch: feat/u56-osm-stops-credit

## Ship rule (written before the work)

John's choice (2026-12-06, menu: "Add one line"): the roadside stops have
come from OpenStreetMap (ODbL, which asks for attribution) since #75 and no
screen credited them. One line under each day's "Along the way" list,
linked to https://www.openstreetmap.org/copyright, in the style of the
town-name credit already on the sheet. Shown with the list, not when it is
closed or empty.

## Done

- `data-stops-credit` under each day's list (PlanWorkspace.tsx).
- Test: the line, its link, once per day with stops, none with no stops.

## Mutation proof

The credit removed: 1 failed; restored, `cmp` same.

## Critic (fresh, blind, 390 px): APPROVED

Taken from its notes before merge: "Places from OpenStreetMap contributors"
(the list's own word, "244 places"; one line at 390 px, where "Roadside
stops from" split the link over two) and 16 px above it, clear of a thumb
aimed at "Show all" (rule 7). Older notes routed: Fushimi Inari three
times and the station kinds (the Japan tidy-up, next); the sheet's title
not following the day, "Save trip" grey, "Towns that fit today" as small
print (backlog).

Cost: none. The screens replayed J4a's recorded route (live count 1).

Weakest part: the credit repeats on every day of a long trip, and with
the town-name credit at the foot of the sheet that is two OpenStreetMap
lines on a two-day trip; one combined footer line is the other choice.
