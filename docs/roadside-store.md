# The roadside store

`data/roadside.sqlite` is every place in the United States a road-tripper might pull
over for, from OpenStreetMap, with a line from Wikidata or Wikipedia where one exists
and a score from the model, built once and looked up at plan time. It is data, not
code: gitignored, 58 MB, rebuilt from the steps below.

## Build

1. `curl -L -o data/osm/us-latest.osm.pbf https://download.geofabrik.de/north-america/us-latest.osm.pbf` (12 GB).
2. `uv venv .venv-osm --python 3.12 && uv pip install --python .venv-osm/bin/python osmium numpy`
3. `.venv-osm/bin/python scripts/osm/extract-roadside.py data/osm/us-latest.osm.pbf data/osm/us-roadside.ndjson` (about 15 minutes, half the machine's memory).
4. `bun run roadside:store -- --from=data/osm/us-roadside.ndjson` (seconds).
5. `bun run roadside:describe` (hours at polite pace; resumable; rerun after a crash).
6. In jev-lab: `.venv/bin/python bench/roadside_store_score.py --dry-run`, then without the flag (about six dollars, capped at ten from the ledger; resumable).

**Japan (U56, 2026-12-05).** The same steps with Geofabrik's
`asia/japan-latest.osm.pbf` (2.59 GB): the extract writes
`data/osm/japan-roadside.ndjson` (2 min 24 s, 3.0 GB peak on the MS-S1,
under a 12 GB memory scope), and step 4 takes `--region=jp`. Every build
declares its region (`src/lib/roadside/regions.ts`; the US is the default,
`--region=us`): it keeps only stops inside the region and removes only that
region's unseen stops, so building Japan cannot delete a US stop. Japan's
meta keys carry `:jp` (`stops:jp`). The first Japan build wrote 123,312
stops, including 1,063 michi-no-eki, 992 service areas, 2,778 onsen, 7,269
temples and 5,034 shrines. Step 6 for Japan is Jev again, through a scorer rebuilt here
(`scripts/jev/score_roadside.py`), because September's scripts are only on the
laptop (John's choice, 2026-12-06, after a local 4B model agreed with Jev only
58 to 61% of the time on balanced pairs, where the simplest guess gets 50%):

- `check --ids <calibration.json>` scores US stops Jev already scored, writing
  nothing. The rebuilt question agreed with September's 60% of the time (AUC
  0.64): the exact wording is in the laptop's script.
- `score --region jp` asks one yes/no a stop; `tags --region jp` asks the
  eighteen questions of `data/tag-questions.json` of every stop at or above
  the 0.45 line. Both resume where they stopped.
- **Japan's line.** A blind review of 120 central Honshu stops (2026-12-06)
  found Jev ranked them well (AUC 0.889 against the reviewer) but its raw 0.45
  passed 31% at 35% precision; raw 0.51 gave 74% precision, 60% recall and
  about 9.7% of Japan passing (the US: 8.5%). So a Japanese stop's `p` is
  Jev's answer minus 0.06, which puts raw 0.51 on the map's one line, and
  `p_raw` keeps the answer itself so the line can move without paying again.
  The store's meta `p_offset:jp` records the shift; the scorer refuses to
  mix two. US rows have no `p_raw` and no shift.
- The key is read by path (`--env-file`, default `~/fantasy/research/.env`),
  never printed. Spend is counted in `data/jev/spend.jsonl` (git-ignored); the
  cap is $3.00 in all (ops' terms, from John's "about $2 to $3").
- The build refuses Japanese institutions, routes and everyday commerce on
  Wikidata by rule (record.ts): of the US's equivalents the model passed
  almost none, and the review called every one "never a stop".
- **Romanized names** (John's choice, 2026-12-06: "label them but also
  romanize the name"). After every Japan build, run
  `~/.venvs/roadtripper-romaji/bin/python -I scripts/osm/romanize-jp.py`
  (set up once with `python3 -m venv ~/.venvs/roadtripper-romaji &&
  ~/.venvs/roadtripper-romaji/bin/pip install pykakasi==2.3.0`; GPL-3.0, a
  build tool only, never in the app). It fills `name_romaji` for every Japan
  stop whose name is Japanese alone, and `romaji_from` says how: `reading`
  (OpenStreetMap's own kana reading, exact), `kana` (a name in kana alone,
  exact) or `dictionary` (pykakasi's reading of kanji, which can be wrong for
  an unusual place name). A column of its own, never `name`: the store keeps
  a score only while a stop's name and kind are unchanged (store-write.ts),
  so a rewritten name would need a paid re-score.
- **Tidied at read time** (src/lib/roadside/japan-tidy.ts, Japan only):
  signboards dropped, a Japanese-only name shown romanized with the Japanese
  beside it, every 道の駅 a roadside station named "Roadside Station X", and
  one row per Wikidata item, the strongest.

## Deploy

The site is Firebase App Hosting, built from `main` on every push, and the store is
not in git. So the build fetches it:

1. `bun run roadside:publish` takes a compact snapshot (`VACUUM INTO`), writes its
   SHA-256 to `data/roadside.sqlite.sha256`, and uploads it as the asset
   `roadside.sqlite` of the GitHub release tagged `roadside-store`, replacing the old
   one. Then commit the checksum file. In that order: publish, then commit.

   **Keep a rollback first.** The upload replaces the live file, so before it, rename the
   live asset on the same release (`gh api -X PATCH
   repos/Anguijm/roadtripper/releases/assets/<id> -f name=roadside-<what>-<date>.sqlite`;
   `gh release view roadside-store --json assets` lists the ids). Its bytes stay on
   GitHub and the build no longer sees it. To roll back: delete the new `roadside.sqlite`
   asset, rename the kept one back to `roadside.sqlite`, and revert the checksum commit
   in a PR; App Hosting rebuilds from that. The US-only store live until the Japan
   publish (2026-12-06, sha256 `899ecaa3…`) is kept that way as
   `roadside-us-2026-10-06.sqlite`. The US and Japan store live until the Japan tidy-up (2026-12-06, sha256 `ca11ba13…`) is kept the same way as `roadside-japan-2026-12-06.sqlite`. The store live from the tidy-up to the second naming pass (sha256 `5bd824e8…`) is `roadside-japan-tidy-2026-12-06.sqlite`. Between the upload and the checksum's merge, a build
   of `main` would refuse the new file and deploy without stops, so merge the checksum
   straight after.
2. `bun run build` runs `scripts/fetch-roadside-store.mjs` first: if `data/roadside.sqlite`
   is present and matches the checksum in git it does nothing; else it downloads the
   asset and keeps it only if the checksum matches. Anything that goes wrong leaves no
   file, prints why, and lets the build go on: the site deploys without roadside stops
   rather than not at all.
3. `outputFileTracingIncludes` in `next.config.ts` carries the file into the standalone
   output beside the atlas, and the store looks there.

The app finds the file, in order, at `ROADSIDE_STORE_PATH`, at `data/roadside.sqlite`
in the working directory, under `.next/standalone/data/`, or, in development only, when
the working directory is a linked git worktree (`git worktree add`), at
`data/roadside.sqlite` in the main checkout, so a feature worktree needs no copy of its
own (a production build never looks for a worktree: a deploy is not one). Which of those it
found is logged once per process in words (`[roadside] store: beside the atlas`), never
the path; a missing file logs one warning per process and the plan page shows no
roadside stops.
