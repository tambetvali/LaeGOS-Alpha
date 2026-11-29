# Lanes — the four axes

A **lane** is a path through the number space along one axis. The number
databases answer *"what is at this row?"*; the lane database answers *"where does
this glyph sit on each axis, and how far does the axis reach at this radius?"*

That is a different question, which is why lanes live in their own file
(`Examples/lanes.json`) with their own format tag rather than as extra columns on
the number rows.

## 1. Four axes

| Axis | Meaning |
| --- | --- |
| `SignedTen` | signed axis, decimal (base-10) reading |
| `SignedDec` | signed axis, glyph (digit) reading |
| `UnSignedTen` | unsigned axis, decimal reading |
| `UnSignedDec` | unsigned axis, glyph reading |

The signed axes **skip zero**: the space has two zeros (`-0` and `+0`), so the
signed position sequence is `-2, -1, +1, +2` at `R = 1` rather than
`-2, -1, 0, +1, +2`. The unsigned axes run `1 .. 4**R` with no gap.

## 2. The format tag

```json
"format": ["SC5N", 0, "0.8", "Data flip."]
```

| Field | Value | Meaning |
| --- | --- | --- |
| 0 | `"SC5N"` | format name |
| 1 | `0` | format revision |
| 2 | `"0.8"` | scale factor of the axis rendering |
| 3 | `"Data flip."` | orientation note: the data is read flipped |

A consumer should check `format[0] === "SC5N"` before interpreting the rest.
This is the only place in the repository where a versioned format tag is used, so
it is also the model to copy if you add your own database file.

## 3. Where a lane value comes from

Every lane record carries its own provenance:

```json
{
  "SrcAxeY": "Axes.SignedTen[\"1\"]",
  "SrcY":    "Axes.SignedTen[\"1\"][\"I\"]",
  "X": 2,
  "Y": -2
}
```

* `SrcAxeY` — the axis table for this radius.
* `SrcY` — the exact cell the `Y` value was read from.
* `X` — the **span** of the axis at that radius.
* `Y` — the **position** of the glyph on that axis.

`X` follows the radius: signed `2 * 4**(R-1)`, unsigned `4**R`. So at `R = 1` the
signed span is 2 and the unsigned span is 4; at `R = 2` they are 8 and 16; at
`R = 3`, 32 and 64.

> The `Src*` strings are documentation, not JSON pointers: the file's root key is
> lowercase `axes`, while the strings are capitalised `Axes.`. Treat them as
> human-readable provenance and read the actual values from the `axes` table.

## 4. Glyphs used in lanes

The lane axes are keyed by the same glyph strings as the number database, but
they also use repeated forms that the number rows do not:

```
I  O  A  E          single digits
II IO IA IE ...     two-digit forms (R = 2)
III ...             three-digit forms (R = 3)
```

The `axes` table assigns each glyph a **step index**:

```json
"axes": {
  "UnSignedTen": { "O": 2, "A": 3, "I": 1, "E": 4, "II": 1, "IO": 2, ... },
  ...
}
```

So the same glyph can be step 1 in one radius and appear again inside a longer
glyph — the lane record, not the glyph name, is what tells you which radius and
which step you are looking at.

## 5. Reading a lane record

```json
"1": {
  "I": {
    "1": {
      "R": 1,
      "Ten": {
        "Signed":   { "SrcAxeY": "...", "SrcY": "...", "X": 2, "Y": -2 },
        "UnSigned": { "SrcAxeY": "...", "SrcY": "...", "X": 4, "Y": 1 }
      },
      "Id": 1,
      "Dec": {
        "Signed":   { "...": "...", "X": 2, "Y": -2 },
        "UnSigned": { "...": "...", "X": 4, "Y": 1 }
      }
    }
  }
}
```

Path: `R["1"]["I"]["1"]` → radius 1, glyph `I`, step 1.

* `Id` is the step within the glyph (1-based, up to `R`).
* `Ten` and `Dec` are the two *readings* of the same position: decimal
  (`Ten`) and glyph (`Dec`). They agree on `X` and `Y`; they differ in which
  axis table they were sourced from.
* Both readings carry `Signed` and `UnSigned` sub-records.

## 6. Lane database vs number database

| | Number database (`numbers.json`) | Lane database (`lanes.json`) |
| --- | --- | --- |
| Shape | `chapters: [{ R, base, numbers: [...] }]` | `{ format, axes, R: { "1": { glyph: { step: ... } } } }` |
| Keyed by | row index | radius → glyph → step |
| Answers | what is at this row | where this glyph sits on each axis |
| `numbers` array | yes | **no** (`numbers` has length 0 / is absent) |

A tool that expects `chapters` will find none in `lanes.json` — that is why
`DataServer` summarises it through its own path rather than through the chapter
count used for the number databases.

## 7. Consumers

* `DataGfx` and `DataCode` use the axis spans (`X`) to scale drawings and code
  offsets.
* `animation.json` uses lane positions to animate the `Data flip.` orientation.
* `DataServer` exposes lanes as `/api/database/lanes` and the raw chapter view
  through the same endpoint family.

## Next

* [LaneDatabase.md](LaneDatabase.md) — the file itself, fully documented.
* [NumberSpace.md](NumberSpace.md) — the space the lanes organise.
* [NumberDatabase.md](NumberDatabase.md) — the row-oriented databases.
