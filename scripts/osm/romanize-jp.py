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
from pykakasi.kanji import Kanwa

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
    ("彼岸花", "ひがんばな"), ("薬師", "やくし"), ("菜の花", "なのはな"), ("弘法", "こうぼう"),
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
KANWA = Kanwa()

# The shapes of a Sino-Japanese (on) reading, most telling first: a mora
# then う or ん (じょう, かん), then い (せい), then く き つ ち (こく), then
# one mora alone. A native reading is usually longer or ends otherwise (つね,
# ちかい); かち and いき have an on reading's shape, so they come last.
ON_SHAPES = [
    re.compile(r"^[\u3041-\u3096][ゃゅょ]?[うん]$"),
    re.compile(r"^[\u3041-\u3096][ゃゅょ]?い$"),
    re.compile(r"^[\u3041-\u3096][ゃゅょ]?[くきつち]$"),
    re.compile(r"^[\u3041-\u3096][ゃゅょ]?$"),
]


def on_reading(ch: str) -> str | None:
    """A kanji's Sino-Japanese reading from pykakasi's own list of its
    readings (常: つね, じょう, とこ, とき; this picks じょう), or None.

    A best-effort guess, and it says so: pykakasi does not mark which of a
    kanji's readings are Sino and which native, so this goes by shape, and a
    kanji with two Sino readings takes the first of the best-shaped tier,
    which can be the wrong one (清 gives しん where 清観寺 is Seikan-ji). A
    native reading with a Sino shape (かち, いき) is tried only after every
    better-shaped one. The Japanese beside the name stays the authority."""
    readings = [r for r, _ in (KANWA.load(ch) or {}).get(ch, [])]
    for shape in ON_SHAPES:
        for r in readings:
            if shape.match(r):
                return r
    return None


def known_word(word: str) -> bool:
    """Whether the dictionary has this word whole (長谷, a place: Hase)."""
    return bool((KANWA.load(word[0]) or {}).get(word))


def temple(text: str) -> str:
    """A temple's name read the Sino-Japanese way, as temple names are
    (成勝寺 Josho-ji, not "Sei Kachi-ji"), when the dictionary does not know
    the temple as one word; one it knows keeps its reading (清水寺
    Kiyomizu-dera, 金閣寺 Kinkaku-ji). The one or two kanji before 寺 or 院:
    a temple's own name is nearly always two (成勝, 天昌) or one, and what
    comes before them is a place or a sect (浄土宗 大本山 増上寺), read as
    the rest of the name is, not the Sino way."""
    m = re.search(r"([\u3400-\u9fff]{1,2})([寺院])$", text)
    if not m:
        return text
    if any(len(sg["orig"]) > 1 and sg["orig"].endswith(m.group(2)) for sg in kks.convert(text)):
        return text
    # A name the dictionary knows (長谷寺: 長谷, Hase) keeps its reading.
    if len(m.group(1)) > 1 and known_word(m.group(1)):
        return text
    ons = [on_reading(ch) for ch in m.group(1)]
    if None in ons:
        return text
    latin = read("".join(ons))
    latin = latin.replace(" ", "").lower()
    tail = "-ji" if m.group(2) == "寺" else "-in"
    return f"{text[: m.start()]} {latin[:1].upper() + latin[1:]}{tail}"


def town_stems() -> list[tuple[str, str]]:
    """Town names the dictionary misreads (山北 "Sanpoku", the town of Yamakita):
    the day-end list's OpenStreetMap English instead, longest first. Only where
    the dictionary disagrees, so a name it reads right is left to it."""
    # The same file and rows as castle_towns: [English, Japanese, lat, lng].
    # Missing or unreadable, no town is fixed and the dictionary reads them all.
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
    if orig == "院" and prev and prev not in PARTICLES:
        return "-in"  # a temple's sub-temple or hall (高月院, Takatsuki-in)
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
    r = re.sub(r" (-ji|-in|-juku)\b", r"\1", r)
    r = re.sub(r" \+(dake|en)\b", r"\1", r).replace("+dake", "dake").replace("+en", "en")
    # Long vowels of kanji readings once (Tokyo, not Toukyou); a loanword's
    # ー stays (ハート "Haato", not "Hato", a pigeon). The particle を as "o".
    r = r.replace("ou", "o").replace("uu", "u").replace("oo", "o")
    r = re.sub(r"\bwo\b", "o", r)
    words = []
    for w in r.split():
        words.append(w if w in PARTICLES else "-".join(x[:1].upper() + x[1:] if x not in ("ji", "dera", "tera", "juku", "in") else x for x in w.split("-")))
    return " ".join(words)


TOWNS: list[tuple[str, str]] = []


def castle_towns() -> set[str]:
    """Towns whose name ends in 城 (新城 Shinshiro, 安城 Anjo): there the
    城 is not a castle (critic, 2026-12-06: "Mokkuru Shin Castle")."""
    # src/lib/plan/places-jp.json, the day-end towns (scripts/build-places-jp.mjs):
    # rows of [English "Shinshiro, Aichi", Japanese "新城市", lat, lng], read
    # from the repo root. Missing or unreadable, no town is spared: castles
    # are then read as castles everywhere, as before this rule.
    try:
        rows = json.load(open("src/lib/plan/places-jp.json", encoding="utf-8"))
    except OSError:
        return set()
    stems = {re.sub(r"[市町村区]$", "", ja) for _en, ja, _lat, _lng in rows}
    return {t for t in stems if t.endswith("城") and len(t) >= 2}


CASTLE_TOWNS: set[str] = set()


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
    # A castle is "X Castle", as the map's own English says (Odawara Castle);
    # not in a name holding a town named for one (新城, Shinshiro).
    castle = not any(t in text for t in CASTLE_TOWNS)
    if castle:
        text = re.sub(r"(?<=[\u3400-\u9fff])城(?:跡|址)", " Castle Ruins ", text)
    if castle:
        text = re.sub(r"(?<=[\u3400-\u9fff])城$", " Castle", text)
    # Inside a name, only before a part of a castle (小田原城お濠, the moat;
    # 掛川城御殿, the palace), so 城山 (a mountain) keeps its reading.
    if castle:
        text = re.sub(r"(?<=[\u3400-\u9fff])城(?=お?濠|お?堀|御殿|本丸|二の丸|三の丸|天守|大手門|櫓|石垣|公園)", " Castle ", text)
    text = temple(text)
    head = ""
    if text.startswith("道の駅"):
        head = "Roadside Station"
        text = text[len("道の駅"):].strip()
    # A town the dictionary misreads, at the start of any word of the name
    # (after "；" in "Gorudenrando ； 木曽岬温泉", or after kana: もっくる新城), never cutting an
    # ending in two: 東温泉 is an onsen, not the city of Toon (東温) and a spring.
    for stem, en in TOWNS:
        for m in re.finditer(rf"(?<![\u3400-\u9fff]){re.escape(stem)}", text):
            end = m.end()
            cuts = any(0 <= text.find(e, m.start()) < end < text.find(e, m.start()) + len(e) for e in SPLIT_IF_BROKEN if text.find(e, m.start()) >= 0)
            if not cuts:
                text = f"{text[: m.start()]} {en} {text[end:]}"
                break
    # Japanese runs are read; anything else (digits, Latin, quotes) is kept.
    pieces = re.split(r"([぀-ヿ㐀-鿿]+)", broken_endings(text))
    body = " ".join(read(p) if JA.match(p) else p.strip() for p in pieces if p.strip())
    out = re.sub(r"\s+", " ", " ".join(x for x in (head, body) if x)).strip()
    out = re.sub(r"\(\s+", "(", re.sub(r"\s+\)", ")", out))
    out = re.sub(r"\s+(-(?:ji|in|juku|dera))\b", r"\1", out)
    out = re.sub(r"\s+([,;:!?])", r"\1", out)
    out = re.sub(r'"\s+([^"]*?)\s*"', r'"\1"', out)
    out = out[:1].upper() + out[1:]
    # "Okama" is a slur in Japanese; a 釜 (cauldron) in a place name after お
    # or 大 is read Ogama, as the waterfalls and pools named for one are.
    out = re.sub(r"\bOkama\b", "Ogama", out)
    return out if re.search(r"[A-Za-z]", out) else None


# The readings the two critics checked (2026-12-06), each one a rule above.
# `--self-test` runs them; keep them passing when a rule changes.
EXPECTED = {
    "清水寺": "Kiyomizu-dera", "金閣寺": "Kinkaku-ji", "成勝寺": "Josho-ji", "天昌寺": "Tensho-ji", "昌泉院": "Shosen-in",
    "薬師寺": "Yakushi-ji", "高月院": "Takatsuki-in", "白骨温泉": "Shirahone Onsen", "東温泉": "Higashi Onsen",
    "西郷山公園": "Nishigo Yama Koen", "掛川花鳥園": "Kakegawa Kachoen", "桜の園": "Sakura no Sono",
    "由比宿": "Yui-juku", "茅ヶ崎城址公園": "Chigasaki Castle Ruins Koen", "亀山城址": "Kameyama Castle Ruins", "山北鉄道公園": "Yamakita Tetsudo Koen",
    "木曽岬温泉": "Kisosaki Onsen", "芦ノ湖": "Ashinoko", "富士山の見える場所": "Fujisan no Mieru Basho",
    "大井PA (東行き)": "Oi PA (Eastbound)", "ハートの丘": "Haato no Oka", "乙女滝 (Otome Taki)": "Otome Taki",
    "道の駅草津": "Roadside Station Kusatsu", "掛川城": "Kakegawa Castle", "小田原城跡": "Odawara Castle Ruins",
    "中山道": "Nakasendo", "東京": "Tokyo", "掛川城御殿": "Kakegawa Castle Goten",
    "ゴールデンランド；木曽岬温泉": "Goruden Land; Kisosaki Onsen",
    "安城公園": "Anjo Koen", "大釜": "Ogama",
    "道の駅 もっくる新城": "Roadside Station Mokkuru Shinshiro",
}


def self_test() -> None:
    TOWNS.extend(town_stems())
    CASTLE_TOWNS.update(castle_towns())
    bad = [(ja, want, romanize(ja)) for ja, want in EXPECTED.items() if romanize(ja) != want]
    for ja, want, got in bad:
        print(f"  {ja}: want {want!r}, got {got!r}")
    print(f"self-test: {len(EXPECTED) - len(bad)} of {len(EXPECTED)} as checked")
    raise SystemExit(1 if bad else 0)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--db", default="data/roadside.sqlite")
    ap.add_argument("--extract", default="data/osm/japan-roadside.ndjson")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--self-test", action="store_true")
    a = ap.parse_args()
    if a.self_test:
        self_test()
    TOWNS.extend(town_stems())
    CASTLE_TOWNS.update(castle_towns())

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
