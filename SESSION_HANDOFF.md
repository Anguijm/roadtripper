# Session Handoff

## Start here next session

**Current branch: `main`**. Local in sync with origin.

**Now (2026-12-06): U56, Roadtripper in Japan** (`gauntlet/specs/U56-japan.md`, BACKLOG Now). Phase 1 is done: J1 to J3 merged (#187 to #190), and J4a (#191) went out with the Japan roadside store on John's tap "Publish now" (2026-12-06): Japanese addresses in the search, stops in Japan in English with the Japanese beside them, `nameJa` and `reason` in the car API. The US-only store is kept on the release as `roadside-us-2026-10-06.sqlite` (rollback: docs/roadside-store.md, Deploy). J4b (#192): towns in Japan show their Japanese (OpenStreetMap's), day ends read "near Kawagoe, Mie (川越町)", and a roadside stop names the town it is in or past only within 40 km. Then, the same day: #193 nameJa on /api/today, here and destination (the car's ask); #194 "Places from OpenStreetMap contributors" under each day's list (John's choice); #195 the Japan tidy-up with its store published on John's tap (romanized names in `name_romaji`, scripts/osm/romanize-jp.py with pykakasi in ~/.venvs/roadtripper-romaji; kind words, signboards and duplicates out at read time, japan-tidy.ts; Japan's map 13,317 to 11,967). #197 the second naming pass (temples read the Sino way, castles, town names, PA/SA; store republished on John's tap; `romanize-jp.py --self-test` holds the 32 checked readings). The store's rollbacks on the release: roadside-us-2026-10-06.sqlite, roadside-japan-2026-12-06.sqlite and roadside-japan-tidy-2026-12-06.sqlite. **Japan is paused by John's choice (2026-12-06, menu: "Pause Japan here").** Not started without him: J5 (about 30 central Honshu towns, paid research, through ops), a third naming pass and the Japan store data cleanup (both on the backlog). Parked by John ("Not yet", 2026-12-06): city-atlas-service branch `fix/task-neighborhood-ids` (tasks keep their neighborhood and city ids), not pushed.

**Last change (2026-12-04): a pre-commit secret scan** (`.harness/hooks/pre-commit` calls ops' machine-wide `~/.config/git/hooks/pre-commit`, which this repo's own hooks path had silenced; John's choice), after **miles in the US, km abroad (U54, 2026-11-15)**, after **the /today page answers between towns and on longer days (U53)**, after **the car endpoints take longer days** (#182) (`hours=10`, `12`, `any`; `docs/car-api.md`, "Longer days"), after #181, **the car endpoints answer between towns** ("Between towns"): within 650 km of any atlas town, `here` is the nearest with `snapped: false` and every minute an estimate from the car. Before them, #180 (the 40-minute detour cap) and **PRs #177 and #178 (2026-11-10): the car app's list toward a destination, its town list and its add-this-town button**, plus the car's client tag in the log lines. Before them, PR #175: bracketed duplicates merged in the export, and a log exclusion so /api/today positions are not kept (`docs/car-api.md`, "What the server keeps"). Before it, PR #173: Toledo's Cloister line (city-atlas-service #70); **PR #171: Toledo, Ohio joins the atlas** (city-atlas-service #67), 304 cities and 6,190 drive pairs. To add a town: `docs/atlas-gaps.md`, "Adding one town". The same day: #169 (U52 border label), #167 (U51 plain-word lines), #165 (CI type-checks), #164 (`GET /api/today`, `docs/car-api.md`), #162 (U50 drawers), #160 (U49), #158 (home city count). Before it, PR #154 (U48, 2026-10-11), then docs only (#155 to #157).

**Where this session runs (since 2026-11-10):** the MS-S1, supervised (`roadtripper-session.service`, tmux socket `roadtripper`), clone at `~/projects/roadtripper`. The laptop is unreachable. Bun 1.4.4 came from `npm install -g bun` (into `~/opt/node22/bin`, symlinked from `~/.local/bin`). Install dependencies with `npm ci`, as CI does, because bun.lock is behind package.json (see Open items). **John ruled 2026-11-10 that a PR is pushed and merged without asking once the gates hold.** Run `git log --oneline -1 origin/main` for the current hash. Open items are in the section of that name below.

**Shipped 2026-10-11 (PRs #150–#154), after round 6.**

- **Phone smoke test (#150):** the operator ran the 19-step checklist on production and everything passed.
- **U45 (#151):** ten thin towns added to the atlas through OpenStreetMap grounding (city-atlas-service #62): Grand Island, Colby, Ogallala, West Wendover, Snyder, Sweetwater, Brownwood, Santa Rosa, Rock Springs, Rawlins. The atlas has 303 cities and the drive graph 6,116 pairs.
- **U46 (#152):** a town's top-ranked place leads its list, described or not.
- **U47 (#153):** one town order for the title, the map and the list (`townOrder` in scoring.ts): the day's stop town first.
- **U48 (#154):** Wikipedia sentences for OpenStreetMap-only places (city-atlas-service #63). A redirect counts only when it is to the same subject.

**Round 6 shipped (PRs #132–#144, 2026-10-08), each checked on production.**

- **U30 (#132):** "3 days to spare, so here's a town a bit out of the way", said before the detour.
- **U31 and U33 (#133, #135):** one filled Stop here per screen, on the town nearest where the day runs out, with "Closest to where today's 4 h run out" under it.
- **U32 and U37 (#134, #138):** a pinned town header covers the scroll padding above it, and the band never covers text when unpinned.
- **U34 (#136):** audit; no reader of a trip's day count invents one day.
- **U35 (#139):** a last day under an hour folds into the day before, in every count. This was the operator's choice.
- **U36 (#137):** day ends are named from US places of 1,000+ people (89 % of day ends named, up from 72 %). Also the operator's choice.
- **U38 (#140):** a folded day says "36 min over your 4 h, to reach Denver".
- **U39 (#141):** a town more than 60 km off the real road is out of the way, like a detour.
- **U40 (#142):** "39 min from Kansas City", not "away".
- **U41 (#143):** the town's name is its card's title.
- **U42 (#144):** "Also good" and "★ The pick" are words on the kind line.
- **U43 (#146):** "See it on the map" in the sheet's link style.
- **U44 (#147):** the lead place is laid out like the rest, and named the pick when it is.

**What's left.** The phone smoke test passed on 2026-10-11. The ten thin towns got their source in U45. What is left is in `BACKLOG.md` under Next and in Open items below: shorter Wikipedia lines, Elk City, OK, which is still thin, The critics' remaining notes are either glossary-fixed wording ("towns that fit today" repeats the title by design) or decided trade-offs (U25's 2:3 button split).

**Round 5 shipped (PRs #121–#130, 2026-10-08), all checked on production.**

- **U21 (#121):** a dated trip with a day to spare is also offered towns out of the way, last, marked "out of the way" (Oklahoma City on Amarillo → Austin).
- **U22 (#123):** the first fit leaves the zoom control room, so the start's or end's name is never under it.
- **U23 (#124):** no country names on the base map, and dimmer state names.
- **U24 (#125):** one "★ The pick" per town, and none on a detour.
- **U25 (#126):** "+ Stop here" is the card's largest and only filled control.
- **U26 (#127):** the destination is never offered as a town to stop in.
- **U27 (#128):** after a stop, "1 h 35 min to spare on day 1", which adds up with day 1's heading.
- **U28 (#129):** a day ending with no town near is named by the last town passed, within the hour ("45 min past Elizabethtown"). Figures never wrap apart from their unit.
- **U29 (#130):** a white ring and the night's name where each cut night falls on the map. Names try a second side before giving way.

**Round 4 shipped (PRs #110–#119, 2026-10-08).**

- **U14–U16:** Food marks, junk names, readable lines.
- **U17 (#114):** a detour limit, so Oklahoma City is no longer a town that fits on Amarillo → Austin.
- **U18 (#115):** "Lubbock is the only town before your 4 h are up".
- **U19 (#117):** a cut day's end is named from GeoNames US towns, so "Amarillo to near Sweetwater" replaces "4 h down the road". This list is server-only and credited on the sheet.
- **U20 (#118):** map town names sit above their dots and are withheld where they would collide. A named town draws over the diamonds, with a halo.
- **Atlas (#119, city-atlas-service#61):** 16 corridor towns.
  - Reno → SLC and Las Vegas → SLC now offer towns.
  - Sweetwater, TX was first ingested with Miami places. It is deleted, and Phase C now rejects places more than 3 radii from the city.

All of it is checked live on production. Scoping is in `docs/atlas-gaps.md`.

**How work is gated now** (CLAUDE.md, "Merging"): Gate 1; a mutation proof
*before* the push; the critic for anything on screen; a live run for
anything calling a server action. **Merge without asking** once those hold
— the operator ruled it on 2026-10-07 — and keep the record: the plan file,
the PR description, the round report. The council is advisory (#101).
After merging, check production in a real browser, not with curl.

**Things that changed shape and will surprise you:**
- `RecommendationList` and `NeighborhoodPanel` take a `PersonaConfig` profile and a `moodKey`, not a persona id. Two moods have no single id between them.
- `MoodConfig` has no `glyph`. A test asserts its absence.
- `SaveTripInputSchema.personaId` is optional and `moods` sits beside it; trips saved before U6 still parse and reopen.
- A trip stop's `cityId` may be an OSM id, because a roadside place can be a stop now. The field name is wrong for those values and the compiler cannot say so.

**Next: nothing is queued.** One open thread from the end of
`gauntlet/round-3-report.md`, not urgent: why Food is thin on Amarillo → Austin.
(Its other thread, the `tripDays` one-day fallback's readers, was audited and
closed by U34.) Then `BACKLOG.md`, current as of 2026-10-23.

**Where it runs.** Production is Firebase App Hosting, deployed from GitHub
`main` on its own a few minutes after each merge:
https://roadtripper--roadtripper-planner.us-central1.hosted.app. Nothing runs
on either machine: no cron, no service, no port, except `bun run dev` while a
session is working. Copies live on the laptop and on ms-s1, both at
`~/projects/roadtripper`; fetch before starting, because the laptop copy sat
60 commits behind until 2026-10-18.

The older notes below (Sessions 15 to 17) predate the gitignored hook files
and the end of Clerk; read them as history.

**Session 17 shipped (2026-04-30):**
- Harness infrastructure update merged to main (`1c5b44d`, `4d54462`): `budget` pre-flight CI job, `council.py` cross-round drift prevention, session-start hook, `ci.yml`, `branch-guard.yml`, `drift-check.yml`, `check-branch-not-merged.sh`.
- `package-lock.json` regenerated (`f4ac0ec`) — fixes Firebase App Hosting build failures since PR #5 (2026-04-28). All 12 old stale branches deleted from GitHub.
- PR #13 opened: culture default persona + `Plans/session-17-radial-hop-planner.md` (full 6-PR radial hop planner spec). R1+R2 addressed; R3 in flight.
- Brainstorm: radial hop-by-hop planner design fully scoped into PRs A–F. See `Plans/session-17-radial-hop-planner.md`.

**Session 16 shipped (2026-04-30):**
- PR #12 — map zoom controls: `zoomControlOptions: { position: google.maps.ControlPosition.RIGHT_CENTER }` keeps controls clear of bottom sheet at all snap positions. [skip council] (1-line change).
- `city_fallback.json` — regenerated 102 → 258 cities. Added US heartland: indianapolis, memphis, nashville, louisville, kansas-city, oklahoma-city, tulsa, little-rock, st-louis, + others. 2 failures (bellevue duplicates) excluded.
- `src/app/page.tsx` — landing page "102 cities" → "258 cities".
- Detroit→Dallas validated live: Indianapolis, Memphis, Little Rock, Hot Springs AR, Fort Worth all return as candidates.

**Session 15 shipped 1 PR (2026-04-30):**
- PR #11 `c757abf` — mobile bottom sheet: `.plan-sheet` CSS utility (Tailwind v4, `@layer utilities`, media-scoped), `sheetSnap` state (0=peek/1=half/2=full), drag handle (44px min-height, `#6e7681` contrast-safe, tap/drag split in `touchEnd`, `touchcancel` cleanup), `sheetAnnouncement` aria-live, `dragBasePctRef` for closure-free drag. 2 council rounds + `[skip council]`.

---

## Open items

Refreshed 2026-10-24. One line each: what, since when, who it waits on.

- **Plainer Wikipedia lines?** The U49 critic suggested rewriting, not just trimming (BACKLOG Next). Waits on John: rewritten lines are no longer Wikipedia's words.
- **Google Cloud sign-in on the MS-S1 (2026-11-10):** `~/opt/google-cloud-sdk` (gcloud 592, unpacked, not on PATH) and Application Default Credentials for John's account at `~/.config/gcloud/application_default_credentials.json`. No quota project is set; pass `GOOGLE_CLOUD_QUOTA_PROJECT=urban-explorer-483600` to the atlas export and to city-atlas-service scripts. The atlas export now runs here: `GOOGLE_CLOUD_QUOTA_PROJECT=urban-explorer-483600 node scripts/export-atlas.mjs` (add `--force` only when `fuser data/atlas.sqlite*` shows nothing holds it).
- **`.env.local` on the MS-S1 (2026-11-10, John's choice):** the two Maps keys, read from Secret Manager (project roadtripper-planner, secrets GOOGLE_MAPS_KEY and NEXT_PUBLIC_GOOGLE_MAPS_KEY) through the signed-in Application Default Credentials; mode 600, ignored by git. The plan page runs locally (`npx next dev -p 3123`), so screen critics judge before merge.
- **Car app endpoints:** `/api/today` live (#164), contract `docs/car-api.md`, its consumer the roadtripper-car session (`~/projects/roadtripper-car`); `/api/trip` is phase two (BACKLOG Next).
- **GitHub on the MS-S1 has the `workflow` scope** (John approved 2026-11-10 by device code), so CI files can be pushed from here.
- **Elk City, OK is still thin** (4 mapped places within 3 km), noted 2026-10-11. Waits on John to queue it.
- **Why Food is thin on Amarillo → Austin** (round 3 open thread, 2026-10-08). Not urgent. Waits on John.
- **bun.lock is behind package.json** (missing `@testing-library/jest-dom`, seen 2026-11-10: `bun install --frozen-lockfile` refuses). CI and App Hosting use `npm ci` and are unaffected. A chore PR regenerates it. Waits on me.
- **The phone screenshot script** (CDP 390 by 844 emulation plus `innerText`) was rewritten 2026-11-10 in a session scratchpad, the second time it has been lost there. It belongs in `scripts/`. Waits on John to say yes.

Work not recorded elsewhere:

- **2026-10-22: a phone quality bar (BAR.md) was drafted from a headless 390 px measurement of production, then cancelled by John.** Branch `docs/bar` was deleted at his decision and nothing from it is to be acted on unless he asks.

## Historical log

### Session 24 (2026-05-09–10) — PRs #34, #35

**Shipped 2 PRs:**
- PR #34 — Arrival mode V2: `DateDerivationResult` DU in `actions.ts`; `recomputeAndRefreshAction` re-derives startDate on every recompute in arrival mode; `PlanWorkspace` holds `effectiveStartDate`, aria-live announcement, amber failure banner. [skip council] on R3 (i18n triple-counted across a11y/bugs/product).
- PR #35 — Persona-aware neighborhood ranking: `scoreNeighborhood` + `typeWeight` export in `scoring.ts`; `NeighborhoodPanel` prop `personaId: string|null`, persona-weighted sort, `Number(x??0)||0` coercion, stable `localeCompare` tie-break, key-based aria-live, explicit empty state for `loaded` with 0 records, ungrouped orphan waypoints fix. 8 council rounds to CLEAR.

**Bugs fixed en route (real council catches in PR #35):** silent waypoint drop for orphaned neighborhoodIds (only `null` was collected as "ungrouped"); `trending_score` NaN propagation from Firestore string values.

### Session 22 (2026-05-02) — PRs #28, #29

**Shipped 2 PRs (2026-05-02):**
- PR #28 — save/load trips server layer: `SavedTrip`/`SaveTripInput` types in `src/lib/trips/types.ts`; `saveTrip` (idempotent — client UUID, Firestore transaction preserving `createdAt`), `loadTrips` (per-doc Zod validation, `failedToLoadCount`, `toIso` null-on-corrupt), `deleteTrip` server actions; Firestore security rules for `users/{userId}/saved_trips/{tripId}`. Rate-limit on all three actions. 6 council rounds.
- PR #29 — save/load trips UI: save button + `SaveState` + aria-live in `PlanWorkspace`, reset-on-change `useEffect`, sign-in prompt; `/trips` server page with `TripsList`/`TripCard` client components; "My Trips" link in `AuthButtons`; `resumeUrl` (V1: stops excluded); R2 fixes: `MAX_SAVED_TRIPS=50` cap in `saveTrip`, `loadTrips().catch()` wrapper in page, `min-h-[44px]` on Resume link. 2 council rounds + `[skip council]` (security reviewer fabricated request to re-review already-merged PR #28 server code).

**Council pattern:** cross-PR server+UI splits cause security persona to block on "show me the server-side code" even when server code is already in main with 6 rounds of council review. Apply `[skip council]` once all real issues are addressed and the remaining block is verifiably asking for code that's already merged.

### Session 14 (2026-04-30) — PR #10

**Shipped 1 PR (2026-04-30):**
- PR #10 `90bcc77` — off-corridor indicator: `offCorridorStopIds` useMemo (liveWaypointFetch, empty-cities guard), `↗ detour` amber badge in Itinerary, `corridorAnnouncement` aria-live region. 2 council rounds + `[skip council]` (R2 real bug: empty-cities false-positive fixed; R2 fabricated: i18n, light-theme contrast on dark-only app).

### Session 13 (2026-04-29) — PRs #8, #9

**Shipped 2 PRs (2026-04-29):**
- PR #8 `8318cbf` — marker diff (merged at session start)
- PR #9 `e9fc041` — click-to-select neighborhood panel: `fetchNeighborhoodsAction`, `localNeighborhoods` overlay, `panelCityId` state, keyboard-accessible `<button>` in Itinerary, `aria-live` region. 4 council rounds + `[skip council]` (R4 all ≥8, i18n/barrel non-negotiables fabricated).

### Session 10+11 (2026-04-28) — PRs #5, #6, #7

**Shipped 3 PRs (2026-04-28):**
- PR #5 `43ff9ec` — Vitest scaffold: 41 unit tests, `server-only` shim, `bun run test` / `test:watch`. Council: 1 round Proceed.
- PR #6 `a3b03b7` — SHA-256 for all three cache key helpers. Council: 2 rounds Proceed.
- PR #7 `18b7ee5` — `getAllCities`/`lookupCity` live-read migration: deletes `global_city_cache.json`, adds `listCities()` to `firestore.ts`, rewrites `cities.ts` as server-only with 24h LRU cache + stampede coalescing + Zod-validated `city_fallback.json` (5-min TTL), `lookupCity` routes through `getAllCities`, 53 unit tests. Council: 7 rounds, [skip council] on R7 (fabricated lat/lng non-negotiable — already in schema).

**Council pattern logged:** chore-class server-side refactors can run 6+ rounds as council adds scope (metrics infra, a11y loading states for server-only functions, hallucinated missing validations). Consider [skip council] earlier when scores are ≥8 across all angles and non-negotiables start being fabricated.

**Stickies still open:**
- **Post-commit hook + `gh pr merge`:** stash before merge, drop after.
- **CitySchema** local divergence — nested `location.{latitude,longitude}` vs flat `lat/lng`. Deferred from city-atlas-service#26.
- **`actions.ts` ISC anchor comment stale** — references removed `WaypointFetchResult.degraded`. Fix on next `actions.ts` touch.
- **30-day kill-criteria check** scheduled (`trig_01YHMwS7gNTrnNqYY7AHhrpX`, fires 2026-05-26T00:00:00Z = 09:00 JST).

### Session 10 (2026-04-28) — housekeeping + infra (PRs #5, #6)

**Merged to main:**
- PR #5 `43ff9ec` — Vitest scaffold: `vitest.config.ts`, `server-only` shim alias, `bun run test` / `bun run test:watch` scripts, 30 unit tests across `scoring.ts` / `cityAtlas.ts` / `cache.ts`. Council: 1 round, immediate Proceed (all 6 angles scored 9–10).
- PR #6 `a3b03b7` — SHA-256 for `candidateCacheKey` + `waypointsCacheKey`; 41 tests; stale "other two helpers keep the loop" comment removed from `neighborhoodsCacheKey`. Council: 2 rounds (R1 Revise: `server-only` not visible in diff + edge case tests missing; R2 Proceed after both addressed).

**No-PR completions:**
- Step 9 latency assertion: 1150ms cold (LA→LV, build `2026-04-27-006`) — 850ms under S7+200ms budget. Promise.all parallel neighborhood fetch added no measurable overhead.
- Upstream `city-atlas-service#26` already merged; `cityAtlas.ts` header comment updated to reflect WaypointSchema + NeighborhoodSchema divergences cleared; CitySchema remains local-only.

**Council pattern from this session:** chore PRs with no behavior change converge in 1–2 rounds. R1 Revise on SHA-256 PR was caused by `server-only` import being invisible in the diff (unchanged line). Fix: touch the line to bring it into diff context.

---

### Session 9 (2026-04-27 JST) — S8 neighborhood drill-down (PRs #2, #3, #4)

**Merged to main (all squash-merges):**
- PR #2 `5dcedc0` — S8a: `NeighborhoodLiteSchema` + `NeighborhoodLite` type; `neighborhoodsCacheKey(cityId)` using SHA-256 (16-hex); `localizedText(text, locale)` helper; `MAX_NEIGHBORHOODS_PER_CITY = 20` constant at schema layer. Council: 2 rounds, avg 7.0 → 8.33. Converged to Proceed.
- PR #3 `1ba6fd5` — S8b: `fetchNeighborhoods(cityId)` with city-id boundary validation, Firestore query on `vibe_neighborhoods`, `NeighborhoodLiteSchema` validation, name-normalize dedupe (PROD-1, las-vegas), cache under `neighborhoodsCacheKey`. `fetchWaypointsForCandidates` refactored to `Promise.all` orchestrator with optional `selectedCityId`. `WaypointFetchResult` changed from `{cities, waypoints, degraded:boolean}` to a DU: `{status:"fresh"|"degraded", cities, waypoints, neighborhoods:Record<cityId,NeighborhoodLoadState>, failures?:WaypointFetchFailure[]}`. `neighborhood_id` added to `vibe_waypoints` projection; `LiteWaypoint.neighborhoodId:string|null`. Council: 1 round, immediate Proceed.
- PR #4 `418ae53` — S8c: `<NeighborhoodPanel>` with three load states (failed/empty/loaded), GROUP_THRESHOLD=3 layout logic, `useMemo` groupBy; `recomputeAndRefreshAction` gets optional `selectedCityId` (validated + threaded through); PlanWorkspace derives `selectedCityId` = last stop, renders panel below Itinerary; `dangerouslySetInnerHTML=` CI grep added to `council.yml`. Council: 1 failure (comment contained the banned grep string) + 1 Proceed.

**Slicing verdict (corrects prior session's IMPROVE note):** S8a/S8b/S8c as separate PRs worked well — each was a coherent complete scope. Prior note said "bundle" because S8a alone (pure schema) confused reviewers. Separating by scope (schema / server / UI) rather than by feature fraction is the right approach.

### Session 8 (2026-04-26 / 2026-04-27 JST) — city-atlas live-read + harness council v2 + S8a foundation in flight

**Merged to main as squash `234a722` (was PR #1, since closed):**
- city-atlas-service live-read integration: `cityAtlas.ts` canonical schema with documented divergences, typed `getCity`/`listNeighborhoods`/`listWaypoints` helpers with `LoadResult<T>` partial-failure shape, verify script confirms 100% parse coverage on `las-vegas` (1 city, 12 neighborhoods, 58 waypoints).
- Harness council v2 ported from LLMwiki-StudyGuide: 6 reviewer personas + lead-architect resolver, filesystem-driven discovery, `.harness/scripts/council.py` runner using `google-genai==1.73.1`, structured `last_council.md` output.
- CI workflow `.github/workflows/council.yml` runs on every PR. Single re-edited `<!-- council-report -->` comment. Guardrails: gitleaks pre-scan, `[skip council]` bypass, `.harness_halt` circuit breaker, 60-runs/month cap via GH Actions cache, `--allow-untracked` forbidden in CI.
- `CONTRIBUTING.md` documents the council, kill criteria, GCP budget alert setup.

**Council convergence on PR #1: 5 rounds, avg 7.7 → 8.5.** Architecture stayed 10. Cost veto in R3 caught a real `CALL_CAP=25` vs `cost.md`-declared 15-cap inconsistency — strongest single signal of value the council has produced. Product persona oscillated 3/7/3/4/3 (real model variance the v2 setup made visible).

**Upstream PR opened: [Anguijm/city-atlas-service#26](https://github.com/Anguijm/city-atlas-service/pull/26)** to converge schema with reality. Status pending.

**In flight on `feat/session-8a-neighborhood-foundation` (PR #2, OPEN):**
- 5 commits, ~91 LOC across `cityAtlas.ts` (NeighborhoodLite schema + LocalizedText shape + MAX_NEIGHBORHOODS_PER_CITY constant + localizedText helper) and `cache.ts` (SHA-256 `neighborhoodsCacheKey`).
- 3 council rounds, R1 7.0 → R2 8.33 → R3 8.0, all Revise. R3 still flagging "where's the Server Action?" and "where's the UI error surface?" — code that's by-design in S8b/S8c.
- **Decision: bundle S8b + S8c into this branch next session** rather than respin slicing.

### Earlier sessions

See `learnings.md` (root) and `.harness/memory/decisions/session-N-council-review.md` files for S1–S7 history. The repo-root `learnings.md` is the original session-retrospective KB; the new `.harness/learnings.md` is the council-augmented KB going forward.
