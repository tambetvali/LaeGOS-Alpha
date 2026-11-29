# Extensions Reference — `extensions.py` ↔ `extensions.js`

The decoder produces the minimal, canonical number database. The extension layer
adds everything richer **on top of** those rows, without touching them:

> the initial implementation stays canonical while more number features are added.

That sentence is the design contract. If an extension ever rewrites a base column
(`Decimal.Num`, `Wave.Num`, `Digits`, `Hex`, `Bin`), it is a bug.

| Implementation | Path | Role |
| --- | --- | --- |
| Python (hand-written, canonical) | `LaeGOS-Skydrive/Examples/extensions.py` | Original; produces the canonical files. |
| JavaScript (DataCore) | `LaeGOS-Skydrive/DataCore/src/extensions.js` | Mirror used by DataServer and the browser tools. |

## 1. What a full run produces

`extensions.py` reads the decoder output and writes six files:

| File | Produced by |
| --- | --- |
| `numbers.json` | rewritten identically (round-trip check) |
| `numbers.bin.json` | rewritten identically |
| `lanes.json` | generated |
| `octaves.json` | generated |
| `animation.json` | generated |
| `complete.json` | generated — the extended number database |

The tests run the script in a scratch directory and assert that **every** produced
file equals the canonical copy in `Examples/`, byte for byte. That is the strongest
compatibility statement in the project: the hand-written scripts and the shipped
data agree exactly.

## 2. The extension pipeline

The JavaScript mirror exposes its passes as data, so servers, docs and UIs can list
them without hard-coding the order. The passes run in this order:

| # | `id` | Adds | Requires |
| --- | --- | --- | --- |
| 1 | `bounds` | The chapter `Bounds` block — the four special anchors. | decoded rows |
| 2 | `float` | The `Float` column: percent and unit readings of the row. | `bounds` |
| 3 | `octave` | The `Octave` column: the row's octave position. | `float` |
| 4 | `decimal-glyphs` | `Decimal.Laegna` / `Decimal.Wave` glyph strings and the `Wave`/`Laegna` `Bin` columns. | decoded rows |
| 5 | `order` | Final field ordering, so the output diff is stable. | all previous |

`order` is last on purpose: it normalises key order so that a regenerated file
compares equal to the shipped one even when a pass inserted fields in a different
sequence.

```js
import { extensionPipeline, applyExtensions } from "../DataCore/src/index.js";

extensionPipeline.map((p) => p.id); // ["bounds", "float", "octave", "decimal-glyphs", "order"]

const extended = applyExtensions(canonicalDatabase); // complete.json content
```

Each pass declares `requires`, so the pipeline is a small dependency graph, not
just a list. Adding a pass means adding it to the list *and* to the documentation
of what it requires.

## 3. What `complete.json` adds

A single row, base columns plus extensions:

```json
{
  "Decimal": { "Num": "1", "Signed": "-1", "Hex": "1", "Bin": "1", "Laegna": "O", "Wave": "O" },
  "Wave":    { "Bin": "O" },
  "Laegna":  { "Bin": "O" },
  "Float": {
    "Num": "0%",
    "Value":  { "Percents": "0.0%", "Units": 0.0 },
    "Signed": { "Percents": "-200.0%", "Units": -2.0 }
  },
  "Octave": {
    "Num": 0.5,
    "Lower":  { "Num": 0.5,  "Signed": -0.5,  "D": 1,  "sD": -1 },
    "Higher": { "Num": 0.25, "Signed": -0.25 }
  }
}
```

### 3.1 `Float`

| Field | Meaning |
| --- | --- |
| `Num` | The row's position as a percentage label, e.g. `"0%"`. |
| `Value.Percents` / `Value.Units` | Unsigned reading: `0.0%` = `0.0` units. |
| `Signed.Percents` / `Signed.Units` | Signed reading, spanning `-200%` to `+200%`. |

The signed float reading is what lets a row be placed on a real number line
without losing the two zeros.

### 3.2 `Octave`

| Field | Meaning |
| --- | --- |
| `Num` | The octave number of this row. |
| `Lower` | The octave below: `Num`, `Signed`, `D`, `sD`. |
| `Higher` | The octave above: `Num`, `Signed`. |

`D` and `sD` are the digit and signed-digit exponents of the lower octave. The
zero-separation test asserts that `Lower` and `Higher` stay distinct around zero —
that is where the two-zero model shows up numerically.

### 3.3 `Decimal.Laegna` / `Decimal.Wave` and the `Bin` columns

The decoder keeps the glyphs in the `Wave` / `Laegna` slots. The
`decimal-glyphs` pass copies the glyph string onto the `Decimal` slot too, so a
consumer reading only `Decimal` still gets the glyphs, and adds the `Bin` column to
the `Wave` / `Laegna` slots (one glyph per digit pair).

## 4. The canonical-preservation rule

The pipeline is written so that extensions are **additive**:

* no base field is overwritten;
* `numbers.json` and `numbers.bin.json` survive a full run unchanged;
* `complete.json`'s base columns equal `numbers.json`'s columns row for row.

There is a test for each of those three statements. If you add a pass, add its
test to the same list, and never make a pass depend on mutating a base field.

## 5. Running it

**Python (canonical)**

```bash
cd LaeGOS-Skydrive/Examples
python3 -c "import extensions; extensions.process_numbers_json()"
```

This rewrites the files in the current directory. Run it in a scratch copy if you
want to compare before trusting it — that is exactly what the test does:

```bash
pytest LaeGOS-Skydrive/DataServer/test/python -q
```

**JavaScript**

```js
import { buildDatabase, applyExtensions } from "../DataCore/src/index.js";

const base = buildDatabase([1, 2, 3, 4], 4, { description: "Laegna / Waveweaver number system export" });
const complete = applyExtensions(base);
```

**HTTP**

```bash
curl -s localhost:3000/api/extensions | jq '.passes[].id'
curl -s localhost:3000/api/verify | jq   # regenerates and diffs live
```

## 6. `internalTools` — the Python helper

`extensions.py` wraps its work in an `internalTools` class with:

| Member | Purpose |
| --- | --- |
| `tools` | The registered extension tools. |
| `refer(...)` | Resolve a row / column reference. |
| `save(...)` | Write a produced file. |
| `ApplyExtensions` | Run the passes over a database. |
| `__init__` | Wire up the tool table. |

The JavaScript mirror does not need `save` (the server never writes canonical
files); it exposes the same logical passes and returns the extended object, so the
data flow is comparable even though the I/O differs.

## 7. Checklist for a new extension

1. Give it an `id` and a `requires` list.
2. Append it to the pipeline **before** `order`.
3. Keep it additive: add fields, never rewrite base ones.
4. Add a test: regenerated file equals the canonical file.
5. Document the new column in §3 with a real example row.
6. If it changes the canonical file, regenerate the canonical file with the
   Python script and commit both the script and the data together.

## Next

* [NumberDatabase.md](NumberDatabase.md) — the files being extended.
* [DecoderReference.md](DecoderReference.md) — the layer underneath.
* [Contributing.md](Contributing.md) — how to add a pass safely.
