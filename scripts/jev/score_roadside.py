"""Score roadside stops with TypeSafe's Jev, rebuilt for U56 (John's choice, 2026-12-06).

The US store was scored in 2026-09 by scripts that live only in the laptop's
jev-lab clone. This rebuilds them from what the project recorded: one yes/no
("would you pull over for this", gauntlet/round-2-report.md) into
`roadside_stop.p`, and the eighteen tag questions in data/tag-questions.json
into `roadside_tag`, asked only of stops at or above the map threshold.

  python3 -I scripts/jev/score_roadside.py check --ids <calib.json> [--dry-run]
  python3 -I scripts/jev/score_roadside.py score --region jp [--limit N] [--box S,W,N,E --sample N] [--dry-run]
  python3 -I scripts/jev/score_roadside.py tags  --region jp [--limit N] [--dry-run]

`check` scores the US stops listed in a calibration file (ids with Jev's
original p) without writing anything, and compares. `score` and `tags` write
to the store and resume where they stopped.

The key is read by path (`--env-file`, default ~/fantasy/research/.env), only
the TYPESAFE_API_KEY line, and never printed. Every billed request is counted
in data/jev/spend.jsonl; a run refuses to start, and stops, when that ledger's
total would pass `--cap-usd` (default $3.00, ops' terms of 2026-12-06: John
approved "about $2 to $3"). A billing
refusal (402) stops the run at once: it is not a transient error
(.harness/learnings.md, session 29).
"""
import argparse
import json
import math
import os
import sqlite3
import sys
import threading
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ENDPOINT = "https://api.typesafe.ai/v1/systemone"
MODEL = "jev-1.13.0"  # pinned, as jev-lab pinned it: thresholds tuned on one version may not hold on the next
PRICE_PER_MTOK = 0.042  # input; output free (jev-lab, docs.typesafe.ai 2026-09-20)
MAP_THRESHOLD = 0.45  # must equal MAP_THRESHOLD in src/lib/roadside/survivors.ts: the line the map shows, and the tags pass asks only above it
# Japan's calibration (2026-12-06). The rebuilt question scores higher than
# September's: on a blind review of 120 central Honshu stops, Jev's raw answer
# ranked them well (AUC 0.889 against the reviewer) but its 0.45 line passed
# 31% of stops at 35% precision. Raw 0.51 gave 74% precision, 60% recall and
# about 9.7% of Japan passing (the US: 8.5%). So a Japanese stop's p is
# Jev's answer plus this offset, putting raw 0.51 on the map's one 0.45 line;
# the US's p is untouched. Recorded in the store as meta `p_offset:jp`.
REGION_OFFSET = {"jp": -0.06, "us": 0.0}
ROOT = Path(__file__).resolve().parent.parent.parent
LEDGER = ROOT / "data" / "jev" / "spend.jsonl"
LABEL = "roadside-u56"
JAPAN = "(lat BETWEEN 24 AND 46 AND lng BETWEEN 122 AND 154)"  # src/lib/roadside/regions.ts
REGION_SQL = {"jp": JAPAN, "us": f"NOT {JAPAN}"}

KIND_WORDS = {
    "attraction": "attraction", "museum": "museum", "viewpoint": "viewpoint", "artwork": "artwork", "theme_park": "theme park",
    "zoo": "zoo", "historic": "historic place", "lighthouse": "lighthouse", "tower": "observation tower", "waterfall": "waterfall",
    "arch": "natural arch", "cave": "cave", "park": "park", "notable": "well-known place", "other": "place",
    "roadside_station": "roadside station (michi-no-eki: local food, produce, toilets)", "service_area": "expressway service area",
    "onsen": "onsen (hot-spring bath)", "shrine": "Shinto shrine", "temple": "Buddhist temple",
}
PULL_OVER = {
    "pull_over": {
        "type": "noul",
        "instructions": "A traveller on a road trip, driving past this place, would pull over to visit it.",
    }
}


def load_key(env_file: str) -> str:
    for line in Path(env_file).expanduser().read_text().splitlines():
        line = line.strip()
        if line.startswith("TYPESAFE_API_KEY="):
            return line.split("=", 1)[1].strip().strip('"').strip("'")
    sys.exit(f"no TYPESAFE_API_KEY line in {env_file}")


def state_of(r: dict) -> dict:
    s = {"name": r["name"], "kind": KIND_WORDS.get(r["kind"], r["kind"])}
    if r.get("name_ja"):
        s["japanese_name"] = r["name_ja"]
    if r.get("detail"):
        s["what_the_map_says"] = r["detail"]
    if r.get("short"):
        s["wikidata_description"] = r["short"]
    if r.get("extract"):
        # 600 characters keeps a stop's state about 200 tokens, inside Jev's
        # state budget and the cost estimate; the lead sentence is what counts.
        s["encyclopedia"] = r["extract"][:600]
    return s


def estimate_tokens(body: dict) -> int:
    # jev-lab's estimator: characters / 3.6, plus about 90 per question.
    return int(len(json.dumps(body, ensure_ascii=False)) / 3.6) + 1 + 90 * len(body["questions"])


def ledger_usd() -> float:
    """This work's spend so far. A line that is not JSON (a write cut short) is
    counted as unknown, which stops the run rather than under-counting."""
    if not LEDGER.exists():
        return 0.0
    total = 0.0
    for line in LEDGER.read_text().splitlines():
        if not line.strip():
            continue
        try:
            row = json.loads(line)
        except json.JSONDecodeError:
            sys.exit(f"{LEDGER} holds a line that is not JSON; check it before spending more")
        if row.get("label") == LABEL:
            total += float(row.get("usd", 0))
    return total


class Billing(Exception):
    pass


class Jev:
    """One request per stop, at most `rate` a second across threads (the API allows 1,200 a minute)."""

    def __init__(self, key: str | None, dry_run: bool, rate: float = 15.0):
        self.key, self.dry_run = key, dry_run
        self.lock = threading.Lock()
        self.next_at = 0.0
        self.gap = 1.0 / rate
        self.calls = self.tokens = 0
        self.est_tokens = 0

    def _pace(self):
        with self.lock:
            now = time.monotonic()
            wait = self.next_at - now
            self.next_at = max(now, self.next_at) + self.gap
        if wait > 0:
            time.sleep(wait)

    def ask(self, state: dict, questions: dict) -> dict | None:
        body = {"state": state, "model": MODEL, "questions": questions}
        est = estimate_tokens(body)
        with self.lock:
            self.est_tokens += est
        if self.dry_run:
            return None
        delay = 1.0
        for _ in range(7):
            self._pace()
            req = urllib.request.Request(ENDPOINT, data=json.dumps(body, ensure_ascii=False).encode(), method="POST",
                                         headers={"Authorization": f"Bearer {self.key}", "Content-Type": "application/json"})
            try:
                with urllib.request.urlopen(req, timeout=60) as resp:
                    out = json.load(resp)
            except urllib.error.HTTPError as e:
                if e.code == 402:
                    raise Billing("Jev answered 402 (payment required): the account is out of credit. Stopping; nothing is retried.")
                if e.code in (429, 529) or e.code >= 500:
                    time.sleep(delay)
                    delay = min(delay * 2, 30)
                    continue
                raise RuntimeError(f"Jev HTTP {e.code}: {e.read()[:300]!r}")
            except (urllib.error.URLError, TimeoutError):
                time.sleep(delay)
                delay = min(delay * 2, 30)
                continue
            used = (out.get("usage") or {}).get("input_tokens") or est
            with self.lock:
                self.calls += 1
                self.tokens += used
            return out
        raise RuntimeError("Jev kept failing after seven attempts")

    def usd(self) -> float:
        return self.tokens / 1e6 * PRICE_PER_MTOK


def write_ledger(jev: Jev, calls: int, tokens: int):
    if calls == 0:
        return
    LEDGER.parent.mkdir(parents=True, exist_ok=True)
    with LEDGER.open("a") as f:
        f.write(json.dumps({"ts": time.strftime("%Y-%m-%dT%H:%M:%S%z"), "label": LABEL, "model": MODEL,
                            "calls": calls, "input_tokens": tokens, "usd": round(tokens / 1e6 * PRICE_PER_MTOK, 6)}) + "\n")


def noul(resp: dict | None, name: str) -> float | None:
    if resp is None:
        return None
    v = ((resp.get("answers") or {}).get(name) or {}).get("noul")
    return float(v) if isinstance(v, (int, float)) and 0 <= v <= 1 else None


def rows(db, sql, args=()):
    db.row_factory = sqlite3.Row
    return [dict(r) for r in db.execute(sql, args)]


def run_batches(jev: Jev, items: list, work, write, cap: float, batch: int = 400, threads: int = 8):
    """`work(item) -> result`; `write(results)` per batch. Stops before a batch that could pass the cap."""
    done = 0
    with ThreadPoolExecutor(threads) as pool:
        for i in range(0, len(items), batch):
            chunk = items[i:i + batch]
            before_calls, before_tokens = jev.calls, jev.tokens
            if not jev.dry_run:
                per = (jev.tokens / jev.calls) if jev.calls else 2000
                if ledger_usd() + len(chunk) * per / 1e6 * PRICE_PER_MTOK > cap:
                    print(f"STOP at the cap: ledger ${ledger_usd():.4f} plus this batch would pass ${cap:.2f}", flush=True)
                    return done, "cap"
            try:
                results = list(pool.map(work, chunk))
            finally:
                write_ledger(jev, jev.calls - before_calls, jev.tokens - before_tokens)
            write(results)
            done += len(chunk)
            print(f"  {done:,}/{len(items):,}  calls {jev.calls:,}  tokens {jev.tokens:,}  ${jev.usd():.4f} this run", flush=True)
    return done, "done"


def auc(scores, labels):
    pos = [s for s, l in zip(scores, labels) if l]
    neg = [s for s, l in zip(scores, labels) if not l]
    if not pos or not neg:
        return float("nan")  # one class only: AUC is undefined
    return sum((p > n) + 0.5 * (p == n) for p in pos for n in neg) / (len(pos) * len(neg))


def spearman(a, b):
    def ranks(xs):
        order = sorted(range(len(xs)), key=lambda i: xs[i])
        r = [0.0] * len(xs)
        i = 0
        while i < len(order):
            j = i
            while j + 1 < len(order) and xs[order[j + 1]] == xs[order[i]]:
                j += 1
            for k in range(i, j + 1):
                r[order[k]] = (i + j) / 2
            i = j + 1
        return r
    ra, rb = ranks(a), ranks(b)
    ma, mb = sum(ra) / len(ra), sum(rb) / len(rb)
    cov = sum((x - ma) * (y - mb) for x, y in zip(ra, rb))
    den = math.sqrt(sum((x - ma) ** 2 for x in ra) * sum((y - mb) ** 2 for y in rb))
    return cov / den if den else float("nan")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["check", "score", "tags"])
    ap.add_argument("--db", default=str(ROOT / "data" / "roadside.sqlite"))
    ap.add_argument("--region", choices=["jp", "us"], default="jp")
    ap.add_argument("--ids", help="check: a calibration JSON with results[].id and results[].jev")
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--box", help="score: only stops inside min_lat,min_lng,max_lat,max_lng")
    ap.add_argument("--sample", type=int, default=0, help="score: a seeded random sample of this many from the box")
    # Ops' term of 2026-12-06: John's tap approved "about $2 to $3", so $3.00 in all for this work.
    ap.add_argument("--cap-usd", type=float, default=3.0)
    ap.add_argument("--env-file", default="~/fantasy/research/.env")
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()

    key = None if a.dry_run else load_key(a.env_file)
    jev = Jev(key, a.dry_run)
    if not a.dry_run and ledger_usd() >= a.cap_usd:
        sys.exit(f"the ledger already holds ${ledger_usd():.4f}, at or over the ${a.cap_usd:.2f} cap")
    now = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())

    if a.mode == "check":
        cal = json.load(open(a.ids))["results"]
        orig = {r["id"]: r["jev"] for r in cal}
        db = sqlite3.connect(f"file:{a.db}?mode=ro", uri=True)
        q = ",".join("?" * len(orig))
        items = rows(db, f"SELECT id, name, NULL AS name_ja, kind, detail, short, extract FROM roadside_stop WHERE id IN ({q})", list(orig))
        out = {}

        def work(r):
            return r["id"], noul(jev.ask(state_of(r), PULL_OVER), "pull_over")

        def write(results):
            out.update(dict(results))

        run_batches(jev, items, work, write, a.cap_usd)
        print(f"{jev.calls} calls, {jev.tokens:,} input tokens billed, ${jev.usd():.4f}; estimate {jev.est_tokens:,} tokens")
        if a.dry_run:
            return
        ids = [i for i in out if out[i] is not None]
        new, old = [out[i] for i in ids], [orig[i] for i in ids]
        lab = [o >= MAP_THRESHOLD for o in old]
        agree = sum((n >= MAP_THRESHOLD) == l for n, l in zip(new, lab)) / len(ids)
        share = sum(lab) / len(lab)
        print(json.dumps({
            "n": len(ids), "unanswered": len(out) - len(ids),
            "auc_vs_original_pass": round(auc(new, lab), 3), "auc_simplest_guess": 0.5,
            "agreement_at_0.45": round(agree, 3), "agreement_simplest_guess": round(max(share, 1 - share), 3),
            "spearman_with_original_p": round(spearman(new, old), 3),
            "mean_abs_diff": round(sum(abs(n - o) for n, o in zip(new, old)) / len(ids), 3),
        }, indent=1))
        return

    db = sqlite3.connect(a.db, timeout=30)
    db.execute("PRAGMA busy_timeout = 30000")
    region = REGION_SQL[a.region]
    limit = f"LIMIT {int(a.limit)}" if a.limit else ""

    offset = REGION_OFFSET[a.region]

    def shifted(p):
        return None if p is None else round(min(1.0, max(0.0, p + offset)), 4)

    if not a.dry_run:
        # A store from before the tag pass, or a fresh one, may lack these.
        db.execute("CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)")
        db.execute("""CREATE TABLE IF NOT EXISTS roadside_tag (stop_id TEXT NOT NULL, tag TEXT NOT NULL, p REAL NOT NULL,
            scored_at TEXT NOT NULL, PRIMARY KEY (stop_id, tag)) WITHOUT ROWID""")
    if "p_raw" not in {r[1] for r in db.execute("PRAGMA table_info(roadside_stop)")} and not a.dry_run:
        db.execute("ALTER TABLE roadside_stop ADD COLUMN p_raw REAL")  # as store-write.ts adds it

    if offset:
        # Once per store: rows scored before the offset existed (the first
        # sample) get it now, and the meta key says it is done.
        done_key = f"p_offset:{a.region}"
        have = db.execute("SELECT value FROM meta WHERE key = ?", (done_key,)).fetchone()
        if have is None and not a.dry_run:
            with db:
                n = db.execute(f"UPDATE roadside_stop SET p_raw = p, p = MIN(1.0, MAX(0.0, ROUND(p + ?, 4))) WHERE p IS NOT NULL AND p_raw IS NULL AND {region}", (offset,)).rowcount
                db.execute("INSERT INTO meta (key, value) VALUES (?, ?)", (done_key, str(offset)))
            print(f"applied the {a.region} offset {offset:+.2f} to {n:,} rows scored before it", flush=True)
        elif have is not None and float(have[0]) != offset:
            sys.exit(f"the store's {done_key} is {have[0]}, not {offset}; refusing to mix two calibrations")

    if a.mode == "score":
        box = ""
        if a.box:
            s_, w_, n_, e_ = (float(x) for x in a.box.split(","))
            box = f"AND lat BETWEEN {s_} AND {n_} AND lng BETWEEN {w_} AND {e_}"
        items = rows(db, f"SELECT id, name, name_ja, kind, detail, short, extract FROM roadside_stop WHERE p IS NULL AND {region} {box} ORDER BY id {limit}")
        if a.sample:
            import random
            items = random.Random(20261206).sample(items, min(a.sample, len(items)))
        print(f"{len(items):,} stops to score in {a.region}", flush=True)

        def work(r):
            return r["id"], noul(jev.ask(state_of(r), PULL_OVER), "pull_over")

        def write(results):
            if jev.dry_run:
                return
            with db:
                db.executemany("UPDATE roadside_stop SET p = ?, p_raw = ?, scored_at = ? WHERE id = ?",
                               [(shifted(p), p, now, i) for i, p in results if p is not None])
    else:
        tq = json.load(open(ROOT / "data" / "tag-questions.json"))
        questions = {t: {"type": "noul", "instructions": tq["questions"][t]} for t in tq["tags"]}
        items = rows(db, f"""SELECT id, name, name_ja, kind, detail, short, extract FROM roadside_stop
            WHERE p >= ? AND {region} AND id NOT IN (SELECT stop_id FROM roadside_tag) ORDER BY id {limit}""", (MAP_THRESHOLD,))
        print(f"{len(items):,} stops to tag in {a.region} ({len(questions)} questions each)", flush=True)

        def work(r):
            resp = jev.ask(state_of(r), questions)
            return r["id"], {t: noul(resp, t) for t in questions}

        def write(results):
            if jev.dry_run:
                return
            with db:
                db.executemany("INSERT OR REPLACE INTO roadside_tag (stop_id, tag, p, scored_at) VALUES (?, ?, ?, ?)",
                               [(i, t, p, now) for i, ps in results for t, p in ps.items() if p is not None])

    try:
        done, why = run_batches(jev, items, work, write, a.cap_usd)
    except Billing as e:
        sys.exit(str(e))
    est_usd = jev.est_tokens / 1e6 * PRICE_PER_MTOK
    print(f"{why}: {done:,} stops, {jev.calls:,} calls, {jev.tokens:,} input tokens billed = ${jev.usd():.4f} "
          f"(estimate {jev.est_tokens:,} tokens = ${est_usd:.4f}); ledger total ${ledger_usd():.4f}")


if __name__ == "__main__":
    main()
