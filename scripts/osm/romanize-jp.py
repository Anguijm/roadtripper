"""
Romanize Japan's Japanese-only roadside stop names (U56, John's choice
2026-12-06: "Label them but also romanize the name"), into the store's
`name_romaji` column, with `romaji_from` saying how it was read:

  reading     OpenStreetMap's own kana reading tag (name:ja-Hira and kin): exact;
  kana        the name is written in kana alone: exact;
  dictionary  pykakasi's reading of kanji: can be wrong for an unusual place name.

  ~/.venvs/roadtripper-romaji/bin/python -I scripts/osm/romanize-jp.py \\
    --db=data/roadside.sqlite --extract=data/osm/japan-roadside.ndjson [--dry-run]

The style is the one on Japan's road signs: Hepburn with long vowels written
once ("Tokyo", "Tenbodai", not "Toukyou"), each word capitalized but the
particles ("no", "wo"), 道の駅 as "Roadside Station", and the common endings
(温泉, 展望台...) read on their own so the dictionary does not fuse them with
the name ("Kusatsu Onsen", not "Kusatsuonsen"). A separate column, never
`name`: the store keeps a stop's score only while its name and kind are
unchanged (store-write.ts), so a rewritten name would cost a paid re-score.
Rerun after every Japan rebuild; it recomputes every row and clears the
column where the name no longer needs it.
"""
import argparse
import json
import re
import sqlite3

import pykakasi

JA = re.compile(r"[぀-ヿ㐀-鿿]")
KANJI = re.compile(r"[㐀-鿿]")
JAPAN = "lat BETWEEN 24 AND 46 AND lng BETWEEN 122 AND 154"
READING_TAGS = ("name:ja-Hira", "name:ja-Kana", "name:ja_kana", "name:ja-Hrkt")
# Endings split out of the dictionary's reading, so a name it knows whole
# keeps its reading (白骨温泉 "Shirahone Onsen", 清水寺 "Kiyomizu-dera")
# and still reads as words, as on road signs: Japanese ending, reading ending,
# and whether the ending is joined with a hyphen (temples) or a space.
ENDINGS = [
    ("温泉", r"onsen", " "), ("神社", r"jinja", " "), ("大社", r"taisha", " "),
    ("公園", r"ko(?:u)?en", " "), ("灯台", r"to(?:u)?dai", " "),
    ("展望台", r"tenbo(?:u)?dai", " "), ("峠", r"to(?:u)?ge", " "),
    ("寺", r"(?:dera|tera|ji)", "-"),
]
# Endings the dictionary sometimes glues to the name before them ("西郷山公園"
# read as 西郷 + 山公 + 園, "Sankou Sono"): when no piece of the reading ends
# in the whole ending, the name is read again with the ending set apart.
SPLIT_IF_BROKEN = {"展望台": "Tenbodai", "温泉": "Onsen", "公園": "Koen", "神社": "Jinja", "大社": "Taisha", "灯台": "Todai"}
# Everyday words the dictionary reads a character at a time (critic, 2026-12-06):
# their kana reading, which is exact.
FIXUPS = [
    ("見える", "みえる"), ("見る", "みる"), ("不動尊", "ふどうそん"), ("大権現", "だいごんげん"), ("権現", "ごんげん"),
    ("大本山", "だいほんざん"), ("関跡", "せきあと"), ("関所跡", "せきしょあと"), ("ふ頭", "ふとう"), ("埠頭", "ふとう"),
    ("群生地", "ぐんせいち"), ("戦没者", "せんぼつしゃ"), ("芦ノ湖", "あしのこ"), ("芦の湖", "あしのこ"),
    ("彼岸花", "ひがんばな"),
]
# Directions in a parking or service area's name, in the words English signs use.
DIRECTIONS = [
    ("東行き", "Eastbound"), ("西行き", "Westbound"), ("北行き", "Northbound"), ("南行き", "Southbound"),
    ("上り", "Inbound"), ("下り", "Outbound"), ("内回り", "Inner Loop"), ("外回り", "Outer Loop"),
]
# Loanwords whose English a driver knows better than their katakana sound.
LOANWORDS = [
    ("サービスエリア", "Service Area"), ("パーキングエリア", "Parking Area"), ("ミュージアム", "Museum"),
    ("ステーション", "Station"), ("ガーデン", "Garden"), ("リゾート", "Resort"), ("センター", "Center"),
    ("ストリート", "Street"), ("マーケット", "Market"), ("レストラン", "Restaurant"), ("ハイウェイ", "Highway"),
    ("ヴィレッジ", "Village"), ("ビレッジ", "Village"), ("キャンプ場", "Campground"), ("フラワー", "Flower"),
    ("ワールド", "World"), ("オアシス", "Oasis"), ("ブリッジ", "Bridge"), ("ポイント", "Point"), ("スポット", "Spot"),
    ("テラス", "Terrace"), ("デッキ", "Deck"), ("パーク", "Park"), ("タワー", "Tower"), ("ハウス", "House"),
    ("ホテル", "Hotel"), ("ランド", "Land"), ("ビーチ", "Beach"), ("ロード", "Road"), ("プラザ", "Plaza"),
    ("ホール", "Hall"), ("ヒルズ", "Hills"), ("ファーム", "Farm"), ("カフェ", "Cafe"), ("ベンチ", "Bench"),
]
PARTICLES = {"no", "o", "ga", "ni", "to", "he", "wa", "e", "de", "ya"}
PUNCT = str.maketrans({
    "「": '"', "」": '"', "『": '"', "』": '"', "（": "(", "）": ")", "・": " ", "･": " ", "　": " ",
    "、": ", ", "，": ", ", "；": "; ", "：": ": ", "＆": " & ", "！": "!", "？": "?", "〜": "", "～": "", "―": "-",
})

kks = pykakasi.kakasi()


def town_stems() -> list[tuple[str, str]]:
    """Town names the dictionary misreads (山北 "Sanpoku", the town of Yamakita):
    the day-end list's OpenStreetMap English instead, longest first. Only where
    the dictionary disagrees, so a name it reads right is left to it."""
    try:
        rows = json.load(open("src/lib/plan/places-jp.json", encoding="utf-8"))
    except OSError:
        return []
    out = {}
    for en, ja, _lat, _lng in rows:
        stem_ja = re.sub(r"[市町村区]$", "", ja)
        stem_en = en.split(",")[0].strip()
        if len(stem_ja) < 2 or not KANJI.search(stem_ja) or not re.fullmatch(r"[A-Za-z][A-Za-z\- ]*", stem_en):
            continue
        fold = lambda t: re.sub(r"[^a-z]", "", t.lower())
        if fold(read(stem_ja)) != fold(stem_en):
            out.setdefault(stem_ja, stem_en)
    return sorted(out.items(), key=lambda kv: -len(kv[0]))


def segment_reading(orig: str, r: str, prev: str) -> str:
    """One dictionary segment's reading, with a known ending split off."""
    if orig == "寺":
        return "-ji"  # a lone 寺 after a name: "-ji" in most temple names (Fudo-ji); some are "-dera"
    if orig == "岳":
        return "+dake"  # a lone 岳 after a mountain's name: "-dake" (glued below)
    if orig == "園" and prev and prev not in PARTICLES:
        return "+en"  # 花鳥園 "Kachoen"; 桜の園 keeps "Sono"
    if orig == "宿" and prev and prev not in PARTICLES:
        return "-juku"  # a post town on an old highway (由比宿, Yui-juku)
    if orig in ("ヶ", "ケ"):
        return "ga"  # 城ヶ池: the dictionary leaves it standing alone only where it does not know the name
    for ja, pat, joiner in ENDINGS:
        if orig.endswith(ja) and len(orig) > len(ja):
            m = re.search(pat + r"$", r)
            if m and m.start() > 0:
                return r[: m.start()] + joiner + r[m.start():]
    return r


def broken_endings(text: str) -> str:
    """The text with each ending the dictionary glued to the name before it
    (東温泉 read 東温 + 泉, "Toon Izumi") set apart as its Latin word, which
    the dictionary cannot glue to anything ("Higashi Onsen")."""
    segs = kks.convert(text)
    for ending, latin in SPLIT_IF_BROKEN.items():
        if ending in text and not any(sg["orig"].endswith(ending) for sg in segs):
            text = text.replace(ending, f" {latin} ")
    return text


def read(text: str) -> str:
    """Hepburn for one run of Japanese, as road signs write it."""
    parts = []
    for seg in kks.convert(text):
        r = seg["hepburn"].strip()
        if r:
            parts.append(segment_reading(seg["orig"], r, parts[-1] if parts else ""))
    r = " ".join(parts)
    r = re.sub(r" (-ji|-juku)\b", r"\1", r)
    r = re.sub(r" \+(dake|en)\b", r"\1", r).replace("+dake", "dake").replace("+en", "en")
    # Long vowels of kanji readings once (Tokyo, not Toukyou); a loanword's
    # ー stays (ハート "Haato", not "Hato", a pigeon). The particle を as "o".
    r = r.replace("ou", "o").replace("uu", "u").replace("oo", "o")
    r = re.sub(r"\bwo\b", "o", r)
    words = []
    for w in r.split():
        words.append(w if w in PARTICLES else "-".join(x[:1].upper() + x[1:] if x not in ("ji", "dera", "tera", "juku") else x for x in w.split("-")))
    return " ".join(words)


TOWNS: list[tuple[str, str]] = []


def romanize(name: str) -> str | None:
    # A Japanese name that carries its own Latin reading in brackets
    # ("乙女滝 (Otome Taki)") is read by it, not by the dictionary.
    own = re.search(r"[(（]\s*([A-Za-z][^()（）]*?)\s*[)）]\s*$", name)
    if own and JA.search(name[: own.start()]):
        return own.group(1)[:1].upper() + own.group(1)[1:]
    text = name.translate(PUNCT).strip()
    # 之 is the old "no" (〜之碑).
    text = text.replace("之", "の")
    for ja, kana in FIXUPS:
        text = text.replace(ja, f" {kana} ")
    for ja, en in DIRECTIONS + LOANWORDS:
        text = text.replace(ja, f" {en} ")
    text = re.sub(r"^ザ\s", "The ", text)
    # "Municipal", "prefectural" and kin read as words of their own; the
    # dictionary otherwise splits 北九州市立美術館 as "Kitakyushushi Tachibi Jutsu Kan".
    text = re.sub(r"(市立|県立|府立|都立|道立|町立|村立|区立|国立|私立)", r" \1 ", text)
    head = ""
    if text.startswith("道の駅"):
        head = "Roadside Station"
        text = text[len("道の駅"):].strip()
    for stem, en in TOWNS:
        # Not when the town's name would cut an ending in two: 東温泉 is an
        # onsen, not the city of Toon (東温) and a spring.
        cuts = any(0 <= text.find(e) < len(stem) < text.find(e) + len(e) for e in SPLIT_IF_BROKEN)
        if text.startswith(stem) and not cuts:
            text = f"{en} {text[len(stem):]}"
            break
    # Japanese runs are read; anything else (digits, Latin, quotes) is kept.
    pieces = re.split(r"([぀-ヿ㐀-鿿]+)", broken_endings(text))
    body = " ".join(read(p) if JA.match(p) else p.strip() for p in pieces if p.strip())
    out = re.sub(r"\s+", " ", " ".join(x for x in (head, body) if x)).strip()
    out = re.sub(r"\(\s+", "(", re.sub(r"\s+\)", ")", out))
    out = re.sub(r"\s+([,;:!?])", r"\1", out)
    out = re.sub(r'"\s+([^"]*?)\s*"', r'"\1"', out)
    out = out[:1].upper() + out[1:]
    return out if re.search(r"[A-Za-z]", out) else None


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--db", default="data/roadside.sqlite")
    ap.add_argument("--extract", default="data/osm/japan-roadside.ndjson")
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    TOWNS.extend(town_stems())

    db = sqlite3.connect(a.db)
    cols = [r[1] for r in db.execute("PRAGMA table_info(roadside_stop)")]
    rows = db.execute(f"SELECT id, name FROM roadside_stop WHERE {JAPAN} AND name_ja IS NULL").fetchall()
    want = {i: n for i, n in rows if JA.search(n)}
    readings = {}
    for line in open(a.extract, encoding="utf-8"):
        if not any(t in line for t in READING_TAGS):
            continue
        e = json.loads(line)
        sid = f"osm:{e['type']}:{e['id']}"
        if sid in want:
            tags = e.get("tags", {})
            r = next((tags[t].strip() for t in READING_TAGS if tags.get(t, "").strip()), None)
            if r and not KANJI.search(r):
                readings[sid] = r

    out, counts = [], {"reading": 0, "kana": 0, "dictionary": 0, "none": 0}
    for sid, name in want.items():
        if sid in readings:
            src, r = "reading", romanize(readings[sid])
        elif not KANJI.search(name):
            src, r = "kana", romanize(name)
        else:
            src, r = "dictionary", romanize(name)
        counts[src if r else "none"] += 1
        out.append((r, src if r else None, sid))
    print(f"Japanese-only stops: {len(want)}; romanized by {counts}")
    for r, src, sid in out[:: max(1, len(out) // 25)][:25]:
        print(f"  {want[sid]} -> {r} ({src})")
    if a.dry_run:
        return
    if "name_romaji" not in cols:
        db.execute("ALTER TABLE roadside_stop ADD COLUMN name_romaji TEXT")
    if "romaji_from" not in cols:
        db.execute("ALTER TABLE roadside_stop ADD COLUMN romaji_from TEXT")
    with db:
        db.execute("UPDATE roadside_stop SET name_romaji = NULL, romaji_from = NULL WHERE name_romaji IS NOT NULL")
        db.executemany("UPDATE roadside_stop SET name_romaji = ?, romaji_from = ? WHERE id = ?", [o for o in out if o[0]])
    db.execute("INSERT OR REPLACE INTO meta (key, value) VALUES ('romanized:jp', datetime('now'))")
    db.commit()
    print(f"wrote {sum(1 for o in out if o[0])} names to name_romaji")


if __name__ == "__main__":
    main()
