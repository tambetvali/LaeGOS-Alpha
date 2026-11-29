# Lane Database — `Examples/lanes.json`

This page documents the lane database that ships in this repository, field by
field. It is the local, smaller copy of the LaeLane lane database; the larger
upstream copy lives in the LaeLane / LaeGOS repositories and uses the same
`SC5N` format, which is why the format tag is versioned.

`lanes.json` is **canonical data**: it is produced by the hand-written
`Examples/extensions.py`, and the automated tests assert that running that script
regenerates this file byte for byte. Do not hand-edit it; change the generator.

---

## 1. Top-level structure

```json
{
  "format": ["SC5N", 0, "0.8", "Data flip."],
  "axes": { "UnSignedTen": {...}, "SignedTen": {...}, "SignedDec": {...}, "UnSignedDec": {...} },
  "R": { "0.5": {...}, "1": {...}, "2": {...}, "3": {...} }
}
```

Three root keys, no `chapters` array and no `numbers` array. That is the single
most important difference from `numbers.json`, and the reason a generic
chapter-walking consumer must special-case this file.

| Key | Type | Purpose |
| --- | --- | --- |
| `format` | array | Format tag: `[name, revision, scale, note]`. |
| `axes` | object | Four axis tables mapping glyph → step index. |
| `R` | object | Radii `"0.5"`, `"1"`, `"2"`, `"3"`, each holding glyph records. |

## 2. The format tag

```json
"format": ["SC5N", 0, "0.8", "Data flip."]
```

| Index | Value | Meaning |
| --- | --- | --- |
| 0 | `"SC5N"` | format name — check this first |
| 1 | `0` | format revision |
| 2 | `"0.8"` | rendering scale of the axes |
| 3 | `"Data flip."` | orientation: the data is read flipped |

Consumers should reject a file whose `format[0]` is not `"SC5N"` rather than
guessing, because the revision index is what allows the layout to change later
without silently breaking readers.

## 3. The four axes

`axes` holds exactly four tables:

```
UnSignedTen   SignedTen   SignedDec   UnSignedDec
```

* `…Ten` — the decimal (base-10) reading of a position.
* `…Dec` — the glyph (digit) reading of the same position.
* `Signed…` — the axis that **skips zero**, because the space has two zeros.
* `UnSigned…` — the axis running `1 .. 4**R` without a gap.

Each table maps a glyph string to its step index:

```json
"axes": {
  "UnSignedTen": { "O": 2, "A": 3, "I": 1, "E": 4, "II": 1, "IO": 2, "IA": 3, "IE": 4, "OI": 5, ... },
  ...
}
```

Note that the key order inside the table is not sorted (`O, A, I, E, …`). JSON
objects are unordered, so never rely on key order — read by key.

## 4. The radius tree

Under `R` the keys are the radii as **strings**: `"0.5"`, `"1"`, `"2"`, `"3"`.
Beware the fractional one: `"0.5"` is the binary radius, the same one that
`numbers.bin.json` uses.

```
R["1"]["I"]["1"]  →  radius 1, glyph "I", step 1
```

Each step record has the same five fields:

```json
{
  "R": 1,
  "Ten": {
    "Signed":   { "SrcAxeY": "Axes.SignedTen[\"1\"]",   "SrcY": "Axes.SignedTen[\"1\"][\"I\"]",   "X": 2, "Y": -2 },
    "UnSigned": { "SrcAxeY": "Axes.UnSignedTen[\"1\"]", "SrcY": "Axes.UnSignedTen[\"1\"][\"I\"]", "X": 4, "Y": 1 }
  },
  "Id": 1,
  "Dec": {
    "Signed":   { "SrcAxeY": "Axes.SignedDec[\"1\"]",   "SrcY": "Axes.SignedDec[\"1\"][\"I\"]",   "X": 2, "Y": -2 },
    "UnSigned": { "SrcAxeY": "Axes.UnSignedDec[\"1\"]", "SrcY": "Axes.UnSignedDec[\"1\"][\"I\"]", "X": 4, "Y": 1 }
  }
}
```

| Field | Meaning |
| --- | --- |
| `R` | The radius this record belongs to (repeated for self-containedness). |
| `Ten` / `Dec` | The decimal reading and the glyph reading of the same position. |
| `Signed` / `UnSigned` | The two axis families inside each reading. |
| `Id` | The step index within the glyph, 1-based, at most `R`. |
| `X` | The span of the axis at this radius. |
| `Y` | The position of the glyph on this axis. |
| `SrcAxeY` | Provenance: which axis table the value came from. |
| `SrcY` | Provenance: which cell inside that table. |

### 4.1 What `X` means

`X` is the reach of the axis, and it follows the radius:

| R | Signed `X` | UnSigned `X` |
| --- | --- | --- |
| 0.5 | 2 | 4 |
| 1 | 2 | 4 |
| 2 | 8 | 16 |
| 3 | 32 | 64 |

So `UnSigned X = 4**R` and `Signed X = 2 * 4**(R-1)`. Anything that draws or
scales the space needs this number, not a guess.

### 4.2 What `Y` means

`Y` is the glyph's coordinate on that axis. On the signed axes the coordinate
sequence **skips zero**:

```
R = 1  Signed:   I → -2,  O → -1,  A → +1,  E → +2
R = 1  UnSigned: I →  1,  O →  2,  A →  3,  E →  4
```

There are two zeros in the number space (`-0` and `+0`), and they occupy the
position between `-1` and `+1` without being a lane step of their own.

> `Y` values are **canonical data**, not a formula to recompute. Some steps
> repeat a coordinate from an earlier step in the same glyph. Read the value from
> the file; the test suite compares the whole regenerated file, so a
> recomputation that drifts will fail loudly.

### 4.3 About the `Src*` strings

`SrcAxeY` and `SrcY` are documentation strings such as
`Axes.SignedTen["1"]["I"]`. The file's actual root key is lowercase `axes`, so
these strings are **not** JSON pointers — treat them as human-readable
provenance and read real values from the `axes` table.

## 5. Worked lookups

**Radius 2, glyph `II`, step 2**

```json
"II": {
  "1": { "R": 2, "Ten": { "Signed": { "X": 2, "Y": -2 }, "UnSigned": { "X": 4, "Y": 1 } }, "Id": 1, ... },
  "2": { "R": 2, "Ten": { "Signed": { "X": 8, "Y": -8 }, "UnSigned": { "X": 16, "Y": 1 } }, "Id": 2, ... }
}
```

The span grows with the step (2 → 8 signed, 4 → 16 unsigned) while the glyph name
stays `II`. This is exactly why lane records are keyed by step: one glyph, several
positions.

**Radius 0.5** exists so the binary chapter has lane coordinates too. Its signed
coordinate for `O` is `-2` and unsigned is `2`, matching the tiny binary
database's second row.

## 6. Querying it from code

```js
import { readFile } from "node:fs/promises";

const lanes = JSON.parse(await readFile("LaeGOS-Skydrive/Examples/lanes.json", "utf8"));

if (lanes.format[0] !== "SC5N") throw new Error("unexpected lane format");

const rec = lanes.R["1"]["I"]["1"];
console.log(rec.Ten.Signed.Y, rec.Ten.Signed.X); // -2 2
```

Through the server:

```bash
curl -s localhost:3000/api/database/lanes | jq '.format'
curl -s "localhost:3000/api/database/lanes/chapter?R=1" | jq '.'
```

## 7. Relationship to the upstream LaeLane copy

* **This repository** ships the small copy documented above; it is the one the
  tests assert and the one the site loads.
* **The larger upstream copy lives in `tambetvali/LaeLane`**, under
  `CanvasMode/lanedatabase/`. Verified at HEAD:

```
CanvasMode/lanedatabase/
  README.md               the R/T model: what a lane is, why the tree is shaped this way
  lanes.json              the lane records
  fullRs/R0.5.json        one file per radius
  fullRs/R1.json
  fullRs/R2.json
  fullRs/R3.json
  fullRs/R4.json
  boundaries.json
  numbers.simp/STRUCTURE.md
  numbers/                rendered SVG/PNG per radius
```

* **`tambetvali/LaeGOS` does not carry the lane JSON.** At HEAD its only lane
  artefact is `History/0004lanes.md`, a narrative document. So "the LaeLane
  database in LaeGOS" means the discussion of it, not the data: the data lives
  in the LaeLane repository.

### 7.1 The R/T model

Upstream describes lanes with two indices:

| Index | Role |
| --- | --- |
| `R` | partitions the *exponential* growth of the number space — digit-length blocks. |
| `T` | enumerates the *linear* sequence inside one such exponential block. |

A lane is an *ideal ordered line*: linear in its own coordinate system,
**exponential** in the number structure underneath, and projective because it
compresses that exponential hierarchy into a linear geometric form.

The `R` here is the same `R` this repository uses. Upstream frames it as the
exponential partition rather than as "radius", but the two coincide: `R` is how
many digit positions the block spans.

### 7.2 What that means for a consumer

* Check `format[0] === "SC5N"` first, then walk `R[radius][glyph][step]` — and do
  not assume which radii exist. This repository has `0.5, 1, 2, 3`; upstream adds
  `4`.
* Upstream splits radii across separate files (`fullRs/R2.json`); this repository
  keeps one `lanes.json` with every radius under a single `R` key. To combine,
  merge by radius key.
* The per-record schema of `fullRs/*.json` was **not** parsed when this page was
  written; read `format` and one record before relying on field names there.

When you add radii or glyphs to either copy, keep the four axes and the five
record fields intact, and bump `format[1]` if the shape itself changes.

## Next

* [Lanes.md](Lanes.md) — what lanes mean conceptually.
* [NumberDatabase.md](NumberDatabase.md) — the row-oriented databases.
* [ExtensionsReference.md](ExtensionsReference.md) — the generator of this file.
