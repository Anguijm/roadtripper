# U56: Roadtripper in Japan

John, 2026-12-05: "I'd like roadtripper to be useful in Japan as well."

In plain words: today a trip in Japan cannot be planned at all. The search takes
only US places, and Japan has five towns, no drive times, no roadside stops and no
names for where a day ends. The code is not tied to the US; the data is. This spec
fills the data in, central Honshu first, and shows names in English with the
Japanese beside them.

## John's choices (2026-12-05, menu)

- **First towns:** central Honshu, about 30 towns from Tokyo to Kyoto and Osaka.
- **Names:** English plus Japanese, as "Takayama (高山)".
- **Tolls:** later, as a step of their own once trips work.

## What is there now (FACT, read 2026-12-05 at f2de905)

- **Search:** `src/components/CityAutocomplete.tsx` restricts the address widget to
  `country: "us"`.
- **Towns:** `data/atlas.sqlite` holds 304 cities. The Japanese ones are Tokyo,
  Yokohama, Osaka, Kyoto and Fukuoka, with 413 places and 79 neighbourhoods.
- **Drive graph:** `scripts/build-drive-graph.mjs` takes only cities in a
  continental-US box (lat 24 to 50, lng -125 to -66); the graph has 6,075 US and
  115 Canadian pairs and none in Japan. One pace (0.7227 min per straight km,
  83 km/h) serves every estimate.
- **Roadside store:** `data/roadside.sqlite`, 328,393 stops from the US
  OpenStreetMap extract, none in Japan. `scripts/osm/extract-roadside.py` keeps
  tourism, historic, man_made, natural, boundary and wikidata-tagged things; it
  has no rule for a michi-no-eki, an onsen or an expressway service area.
- **Day-end names:** `src/lib/plan/places-us.json`, US places only.
- **Units:** km already, by U54.
- **Japanese names exist upstream.** city-atlas-service's registry has a
  `vernacularName` per city ("東京 — Tōkyō"), and the atlas schema allows a `ja`
  in every localized text. `scripts/export-atlas.mjs` keeps only `en`.
- **The Japan extract** from Geofabrik is 2.59 GB (2026-12-05 HEAD request), a
  fifth of the US file.

## Deliverables, in order, each its own PR

**Status (2026-12-06):** J1 #187, J2 #189, J3 #190 merged; J4a #191 merged with the Japan store published (John's tap "Publish now"). J4 was split: J4a is the search and the stops' Japanese names; J4b, the towns' Japanese names and Japanese beside day-end names, is on branch `feat/u56-j4b-japanese-town-names`: the names come from OpenStreetMap (`scripts/build-towns-ja.mjs`), not `vernacularName`, which is an epithet field (Kyoto's pairs 京都 with "The Thousand-Year Capital"; Fukuoka's is 博多). Its critic also fixed the far "past Yokohama" anchors. J5 waits on John and ops (paid).

**Phase 1: Japan works on the five towns it has (no research spend).**

1. **J1, the Japan roadside store.** The Japan extract through
   `extract-roadside.py`, with Japan's own kinds added and kept in step with
   `kindFromTags` in `src/lib/roadside/record.ts`:
   - michi-no-eki (roadside stations);
   - expressway service and parking areas;
   - onsen (`amenity=public_bath` with `bath:type=onsen`);
   - shrines and temples only with a Wikidata item or a heritage tag, since
     Japan has well over a hundred thousand.

   Names keep `name` (Japanese) and `name:en`. Lines from English Wikidata or
   Wikipedia where they exist (`roadside:describe`), then the mood scores
   (jev-lab, a fraction of the US run's six dollars). One store, US plus Japan,
   published as now. Heavy: ops check-in before the download and the extract.
2. **J2, Japanese day-end names:** `places-jp.json` from the same extract
   (`place=city|town|village` with `name` and `name:en`), chosen by
   position the way `places-us.json` is.
3. **J3, drive times in Japan:**
   - The graph takes a second box: Japan's four main islands, roughly lat 31 to
     45.6 and lng 129.5 to 146, which are joined by road. Okinawa stays out.
   - A pace per country, measured from each country's own pairs, so an
     estimate between towns in Japan is not at US speed.
   - Pairs come from Google's route matrix, since the ORS key is not on this
     machine. For the five towns that is 20 pairs. The money map gets checked
     first.
4. **J4, search and names on screen:**
   - The address search takes Japan (`country: ["us", "jp"]`).
   - A town's name shows as "English (日本語)" from `vernacularName`, and a
     place's name likewise where the atlas or the store has a `ja`.
   - The export keeps `ja`.
   - Where a stop has only a Japanese name, the Japanese shows alone; romaji
     is an open question below.
   - The car API gains optional `nameJa` fields. That is a contract change in
     `docs/car-api.md`, and the car session gets told before the merge.

**Phase 2: central Honshu towns (about 30).**

5. **J5, the towns.** The one-town recipe in `docs/atlas-gaps.md`, in batches,
   each batch its own PR with its drive pairs. A draft list, for John to change:
   - Around Tokyo: Kamakura, Hakone, Atami, Shimoda, Nikko, Kawaguchiko,
     Karuizawa, Kusatsu.
   - Chubu: Matsumoto, Nagano, Takayama, Gero, Shirakawa-go, Kanazawa, Toyama,
     Nagoya, Shizuoka, Hamamatsu.
   - Kansai: Nara, Ise, Kobe, Himeji, Hikone, Koyasan, Wakayama.

   The cost is about 100 Gemini 2.5 Pro calls (3 to 4 a town) and about 1,000
   drive pairs. The money map, then ops, before each batch. **The towns go into
   the shared `urbanexplorer` database**, so they appear in Urban Explorer too;
   that session gets told.

**Later (John: tolls later):** toll cost per day and an avoid-tolls switch,
after checking what the Routes API charges for toll prices and whether it
covers Japan (Unverified).

## Acceptance

- On production, a trip from Tokyo to Kyoto shows days ending at named Japanese
  places, roadside stops including michi-no-eki and onsen, and towns that fit
  with drive times from the graph.
- `/today` from Hakone answers with towns and stops in km, names in English with
  the Japanese beside them.
- No figure on a US trip moves (the U54 rule).
- The car's `/api/today` answers in Japan with no Routes call.

## Constraints

- Every distance in km in Japan (U54).
- No paid call at plan time beyond what a US trip makes.
- The rate limit layers stay as they are.
- Heavy work (the 2.59 GB download, the extract) checks in with ops first.
  Spending (Gemini, the route matrix) is checked against the money map, then
  through ops.

## Open questions

- **Romaji for Japanese-only stop names** (a transliteration library such as
  pykakasi, approximate for place names), or the Japanese alone. To be asked
  with J1's screenshots.
- **Thin towns.** The scrapers lean on English sources (Wikipedia, Atlas
  Obscura, Time Out, Reddit). A small Japanese town may come back thin, as Elk
  City did. Assessment: Kansai and the Tokyo day trips will be fine; Gero and
  Shirakawa-go are the ones to watch.

## Weakest part

The roadside store's lines come from English Wikidata and Wikipedia, which
cover Japan's famous places and miss most michi-no-eki and small onsen.
Assessment: many Japanese stops will show a name and a kind with no line, unless
a later step translates Japanese Wikipedia lines, which is a model cost.
