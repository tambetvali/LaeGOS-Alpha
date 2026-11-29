# Number Database — the canonical JSON files

All canonical databases live in `LaeGOS-Skydrive/Examples/` and are produced by
the hand-written scripts (`decoder.py`, `extensions.py`). They are **the
specification** of the number space: the scripts are tested against them, not the
other way round.

| File | Generator | R | base | rows | Shape |
| --- | --- | --- | --- | --- | --- |
| `numbers.json` | `decoder.py` (`MathScript`) | 1, 2, 3, 4 | 4 | 8, 20, 68, 260 | `chapters[]` |
| `numbers.bin.json` | `decoder.py` (tiny binary variant) | 0.5 | 2 | 6 | `chapters[]`, minimal rows |
| `complete.json` | `extensions.py` | 1, 2, 3, 4 | 4 | 8, 20, 68, 260 | `chapters[]`, extended rows |
| `lanes.json` | `extensions.py` | 0.5, 1, 2, 3 | — | — | `format` + `axes` + `R` |
| `octaves.json` | `extensions.py` | — | — | — | `chapters[]` |
| `animation.json` | `extensions.py` | — | — | — | `chapters[]` |

`lanes.json` is documented separately in [LaneDatabase.md](LaneDatabase.md)
because its shape is completely different. This page covers the row-oriented
files.

All six files are canonical: running the Python generator reproduces them byte for
byte, and the tests assert that.

---

## 1. `numbers.bin.json` — the tiny binary database, row by row

This is the smallest complete database in the repository (6 rows, ~2 KB) and the
best place to start: it shows every feature of the format without the volume of
`numbers.json`.

```json
{
  "meta": { "version": 1, "description": "Laegna / Waveweaver tiny number system" },
  "chapters": [ { "R": 0.5, "base": 2, "special": "binary", "numbers": [ ... ] } ]
}
```

Chapter header: `R = 0.5`, `base = 2`, `special = "binary"`. The `special` field
marks this chapter as the deliberately minimal binary export.

### 1.1 All six rows, verbatim

```json
{"Decimal":{"Num":"0","Signed":"-inf","Hex":"0","Bin":"0"},"Wave":{"Bin":"W"},"Laegna":{"Bin":"W"}}
{"Decimal":{"Num":"1","Signed":"-1","Hex":"1","Bin":"1"},"Wave":{"Bin":"O"},"Laegna":{"Bin":"O"}}
{"Decimal":{"Num":1.5,"Signed":"-0","Hex":null,"Bin":null},"Wave":{"Bin":"V"},"Laegna":{"Bin":"V"}}
{"Decimal":{"Num":1.5,"Signed":"+0","Hex":null,"Bin":null},"Wave":{"Bin":"U"},"Laegna":{"Bin":"U"}}
{"Decimal":{"Num":"2","Signed":"+1","Hex":"2","Bin":"10"},"Wave":{"Bin":"A"},"Laegna":{"Bin":"A"}}
{"Decimal":{"Num":"2inf","Signed":"+inf","Hex":null,"Bin":null},"Wave":{"Bin":"∩"},"Laegna":{"Bin":"∩"}}
```

### 1.2 Reading it

| # | `Decimal.Num` | `Decimal.Signed` | `Wave.Bin` | `Laegna.Bin` | What it is |
| --- | --- | --- | --- | --- | --- |
| 0 | `"0"` | `"-inf"` | `W` | `W` | negative infinity |
| 1 | `"1"` | `"-1"` | `O` | `O` | the only finite negative |
| 2 | `1.5` | `"-0"` | `V` | `V` | negative zero |
| 3 | `1.5` | `"+0"` | `U` | `U` | positive zero |
| 4 | `"2"` | `"+1"` | `A` | `A` | the only finite positive |
| 5 | `"2inf"` | `"+inf"` | `∩` | `∩` | positive infinity |

Four of the six rows are the special rows. The two finite rows are `O` (digit 1)
and `A` (digit 2) — with one binary digit, the usable digit values are 1 and 2,
not 0 and 3.

### 1.3 What makes this export "minimal"

Compare a row here with the same row in `numbers.json`:

| Field | `numbers.bin.json` | `numbers.json` |
| --- | --- | --- |
| `Wave.Num` | absent | `"IO"` etc. |
| `Wave.Digits` | absent | `[0, 1]` etc. |
| `Wave.Hex` | absent | present, often `null` |
| `Wave.Bin` | present, **one glyph** | present, two glyphs per digit |
| `Decimal.Hex` / `Decimal.Bin` | present | present |

So the tiny export keeps exactly one glyph column. That is intentional: it is the
minimum needed to identify the row, and it makes the file readable end to end.

### 1.4 Decimal labels in the tiny chapter

* `half = base ** R / 2 = 1`, so the zeros are labelled `1 + 0.5 = 1.5`.
* The negative row is labelled `"-1"` — with `half = 1` there is only one
  negative position, and this chapter labels it directly rather than through the
  fixed `-8` frame that the base-4 export uses (see §2.3).
* `"2inf"` is the positive-infinity label in every chapter.

### 1.5 Why `R = 0.5` matters for implementers

`4 ** 0.5 = 2` and `2 ** 0.5 ≈ 1.41`. The canonical rule is the digit length
`max(1, round(R))`, which gives one digit here. A port that recurses on `R - 1`
without rounding never terminates on this chapter — this file exists precisely to
catch that bug. See
[DecoderReference.md](DecoderReference.md#4-enumerating-the-space-countr).

---

## 2. `numbers.json` — the full base-4 database

```json
{
  "meta": { "version": 1, "description": "Laegna / Waveweaver number system export" },
  "chapters": [ { "R": 1, "base": 4, "numbers": [ ... ] }, ... ]
}
```

Four chapters: `R = 1, 2, 3, 4` with `4+4`, `16+4`, `64+4`, `256+4` rows.

### 2.1 The `R = 1` chapter, all eight rows

```json
{"Decimal":{"Num":"0","Signed":"-inf","Hex":"0","Bin":"0"},"Wave":{"Num":"W","Hex":null,"Bin":"WW"},"Laegna":{"Num":"W","Hex":null,"Bin":"WW"}}
{"Decimal":{"Num":"1","Signed":"-8","Hex":"1","Bin":"1"},"Wave":{"Num":"I","Digits":[0],"Hex":null,"Bin":"OO"},"Laegna":{"Num":"I","Digits":[0],"Hex":null,"Bin":"OO"}}
{"Decimal":{"Num":"2","Signed":"-7","Hex":"2","Bin":"10"},"Wave":{"Num":"O","Digits":[1],"Hex":null,"Bin":"OA"},"Laegna":{"Num":"O","Digits":[1],"Hex":null,"Bin":"OA"}}
{"Decimal":{"Num":2.5,"Signed":"-0","Hex":null,"Bin":null},"Wave":{"Num":"V","Hex":null,"Bin":"VV"},"Laegna":{"Num":"V","Hex":null,"Bin":"VV"}}
{"Decimal":{"Num":2.5,"Signed":"+0","Hex":null,"Bin":null},"Wave":{"Num":"U","Hex":null,"Bin":"UU"},"Laegna":{"Num":"U","Hex":null,"Bin":"UU"}}
{"Decimal":{"Num":"3","Signed":"+1","Hex":"3","Bin":"11"},"Wave":{"Num":"A","Digits":[2],"Hex":null,"Bin":"AO"},"Laegna":{"Num":"A","Digits":[2],"Hex":null,"Bin":"AO"}}
{"Decimal":{"Num":"4","Signed":"+2","Hex":"4","Bin":"100"},"Wave":{"Num":"E","Digits":[3],"Hex":null,"Bin":"AA"},"Laegna":{"Num":"E","Digits":[3],"Hex":null,"Bin":"AA"}}
{"Decimal":{"Num":"2inf","Signed":"+inf","Hex":null,"Bin":null},"Wave":{"Num":"∩","Hex":null,"Bin":"∩∩"},"Laegna":{"Num":"∩","Hex":null,"Bin":"∩∩"}}
```

Every `Hex` in the `Wave`/`Laegna` slots is `null` here: at `R = 1` a glyph is a
half pair, and a half pair has no hex label.

### 2.2 The `R = 2` chapter in summary

20 rows. Negative side `Num` 1..8 with `Signed` `-8 .. -1`, zeros at `8.5`, and the
last positive row `Num "16"`, `Signed "+8"`.

### 2.3 The fixed `-8` frame — a canonical quirk

The negative side of the **base-4** export is anchored to the fixed range
`-8 … -1`, so a chapter shows the first `half` entries of that frame:

| R | half | negative `Signed` shown |
| --- | --- | --- |
| 1 | 2 | `-8, -7` |
| 2 | 8 | `-8 … -1` |

This is what the canonical script produces and what `numbers.json` stores. It is
deliberately preserved by the JavaScript port rather than "corrected", because
the file is canonical. The positive side is different: it runs `+1 … +half`.

If you build a consumer, read `Decimal.Signed` from the file instead of computing
it, and you will be right for every chapter.

---

## 3. `complete.json` — the extended database

`complete.json` is canonical too: same chapters, same rows, same `Decimal` /
`Wave` / `Laegna` values as `numbers.json`, plus extension columns. See
[ExtensionsReference.md](ExtensionsReference.md) for the added fields.

Chapter keys: `Bounds`, `R`, `base`, `numbers`, `special`.

```json
{"Decimal":{"Num":"1","Signed":"-1","Hex":"1","Bin":"1","Laegna":"O","Wave":"O"},
 "Wave":{"Bin":"O"},"Laegna":{"Bin":"O"},
 "Float":{"Num":"0%","Value":{"Percents":"0.0%","Units":0.0},
          "Signed":{"Percents":"-200.0%","Units":-2.0}},
 "Octave":{"Num":0.5,"Lower":{"Num":0.5,"Signed":-0.5,"D":1,"sD":-1},
           "Higher":{"Num":0.25,"Signed":-0.25}}}
```

The important property: **the extension pass never rewrites the base columns.**
`numbers.json` and the base part of `complete.json` stay byte-identical, which the
test suite asserts directly.

---

## 4. `octaves.json` — octave selection

```json
{ "meta": { "version": 1, "description": "Laegna / Octave selector number system of Z, X and Y" },
  "chapters": [ { "R": ..., "base": ..., "numbers": [ ... ] } ] }
```

Chapter keys: `R`, `base`, `numbers`. Each row carries four blocks:

| Block | Fields |
| --- | --- |
| `Expr` | `Digits` |
| `Simp` | `D` |
| `Props` | `k`, `L`, `zoom` |
| `Visual` | `Num`, `NumExp`, `NumLog`, `ScaledMult`, `Signed{Boundaries, DigitValues}`, `Unsigned{...}` |

`Visual.Signed.Boundaries` names the five landmarks `MinusTwo`, `MinusOne`,
`Zero`, `PlusOne`, `PlusTwo` with both a `Float` and a `Percent` value, and
`Visual.Signed.DigitValues` gives the value of a digit at each boundary. This is
the file to read when you need "how big is this number on screen".

---

## 5. `animation.json` — animation chapters

```json
{ "chapters": [ { "Bounds": ..., "Id": ..., "Name": ..., "R": ..., "base": ..., "numbers": [ ... ] } ] }
```

`meta` is `null` in this file. Each chapter is named and identified, so an
animation player can pick a chapter by `Id` or `Name` instead of by index. This is
the only database with named chapters — a useful pattern to copy for your own
files.

---

## 6. Loading them

**JavaScript (DataCore / DataServer)**

```js
import { loadDatabase, listDatabases } from "./src/databases.js";

const numbers = await loadDatabase("numbers");   // numbers.json
const summary = await listDatabases();           // counts, bytes, meta
```

**Python**

```python
import json, pathlib
data = json.loads(pathlib.Path("LaeGOS-Skydrive/Examples/numbers.bin.json").read_text())
```

**HTTP**

```bash
curl -s localhost:3000/api/databases | jq
curl -s localhost:3000/api/database/bin | jq '.chapters[0].numbers | length'   # 6
curl -s "localhost:3000/api/database/numbers/chapter?R=2" | jq
```

## 7. Rules for adding a database

1. Put it in `Examples/` and register it in `DATABASE_FILES`
   (`LaeGOS-Skydrive/DataServer/src/databases.js`).
2. Generate it from a script — never hand-edit JSON that a script can produce.
3. Keep `meta.version` and a `description`.
4. Add a test that regenerates it and compares; see
   [Contributing.md](Contributing.md).
5. Document it here, and if it is small, document it row by row like §1.

## Next

* [LaneDatabase.md](LaneDatabase.md) — the `SC5N` lane database.
* [ExtensionsReference.md](ExtensionsReference.md) — how `complete.json` is built.
* [DecoderReference.md](DecoderReference.md) — how `numbers.json` is built.
