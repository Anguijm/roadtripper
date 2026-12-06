<!-- WARNING: .harness/hooks/pre-push greps this file for the current branch
     name and for lines beginning 'Cost:' and 'Weakest part:'. Renaming or
     removing those labels turns the pre-push gate into a no-op. -->

# Active plan — roadtripper

Branch: docs/u56-status

## Ship rule

Records only: SESSION_HANDOFF and the U56 spec say what went live on
2026-12-06 (#192 to #195), and docs/car-api.md says a Japanese-only stop now
has a romanized `name` with the Japanese in `nameJa`. No code.

Live evidence for #195 (16:08:19 JST): Tokyo toward Kyoto names 道の駅草津
"Roadside Station Kusatsu", a roadside station, and no stop is named in
Japanese alone; Detroit toward Louisville unchanged. ~/ops/log.md, the
2026-12-06 16:08 LIVE roadtripper line.

Cost: none.

Weakest part: none of substance; docs only.
