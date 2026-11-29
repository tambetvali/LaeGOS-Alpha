# Read a canonical number together with its lane coordinate

This note connects two different, canonical views of the same Laegna data in this repository. It is intentionally beside the DataCore documentation rather than at the repository root.

- [`Examples/numbers.json`](../Examples/numbers.json) is row-oriented: each row relates `Decimal`, `Wave`, and `Laegna` readings.
- [`Examples/lanes.json`](../Examples/lanes.json) is coordinate-oriented: it describes glyph positions and axis spans by radius, glyph, and step.
- The [Number database reference](./NumberDatabase.md), [Lane database reference](./LaneDatabase.md), [Number space](./NumberSpace.md), and [four axes](./Lanes.md) define the underlying contracts. See also the [decoder contract](./DecoderReference.md).

The useful connection is not that these files repeat one value. They answer different questions about a shared glyph: “which row/readings carry it?” versus “where is it on a chosen lane axis?”

## A worked lookup: `I` at radius 1

In the number database, the `R = 1` chapter has a row whose `Laegna.Num` is `I`. Its `Decimal.Signed` label is `-8` in the canonical base-4 export. In the lane database, `R["1"]["I"]["1"]` gives signed-axis `Y = -2` and span `X = 2`.

Those values are not contradictory and should not be substituted for each other:

- `Decimal.Signed` is the canonical signed label in the row-oriented number representation.
- lane `Y` is a coordinate in an SC5N axis; lane `X` is that axis's span.
- A consumer should preserve which representation each value came from. In particular, do not infer a physical distance or an ordinary real-number equality from the matching glyph alone.

The same distinction is useful when comparing `O`, `A`, and `E`, or when moving to another radius. The database row carries the number-system fields; the lane record carries the coordinate fields.

## Python: join the two views without conflating them

Run this from the repository root. It uses only Python's standard library and looks up the row and its corresponding lane step:

```python
import json
from pathlib import Path

examples = Path("LaeGOS-Skydrive/Examples")
numbers = json.loads((examples / "numbers.json").read_text(encoding="utf-8"))
lanes = json.loads((examples / "lanes.json").read_text(encoding="utf-8"))

chapter = next(c for c in numbers["chapters"] if c["R"] == 1)
row = next(r for r in chapter["numbers"] if r.get("Laegna", {}).get("Num") == "I")
lane = lanes["R"]["1"]["I"]["1"]

print("canonical signed label:", row["Decimal"]["Signed"])
print("signed lane coordinate:", lane["Ten"]["Signed"]["Y"])
print("signed lane span:", lane["Ten"]["Signed"]["X"])
```

Expected output for these files:

```text
canonical signed label: -8
signed lane coordinate: -2
signed lane span: 2
```

The separate labels make the representation boundary explicit. If you write a converter, give its source and target representations names and test it against a stated mapping; do not silently treat `-8` and `-2` as the same quantity.

## JavaScript: same lookup, same distinction

```js
import { readFile } from "node:fs/promises";

const root = "LaeGOS-Skydrive/Examples";
const [numbers, lanes] = await Promise.all([
  readFile(`${root}/numbers.json`, "utf8").then(JSON.parse),
  readFile(`${root}/lanes.json`, "utf8").then(JSON.parse),
]);

const chapter = numbers.chapters.find((c) => c.R === 1);
const row = chapter.numbers.find((r) => r.Laegna?.Num === "I");
const lane = lanes.R["1"]["I"]["1"];

console.log({
  canonicalSignedLabel: row.Decimal.Signed,
  signedLaneY: lane.Ten.Signed.Y,
  signedLaneSpanX: lane.Ten.Signed.X,
});
```

## Shell: inspect the stored fields directly

```bash
jq '.chapters[] | select(.R == 1) | .numbers[] | select(.Laegna.Num == "I") | {Decimal, Laegna}' \
  LaeGOS-Skydrive/Examples/numbers.json

jq '.R["1"]["I"]["1"].Ten.Signed' \
  LaeGOS-Skydrive/Examples/lanes.json
```

This is also a simple debugging recipe: inspect each file independently before writing a join or visualization.

## What the connection lets you build

These are practical experiments supported by the recorded fields, not claims that the database already implements a physical theory or an arithmetic engine:

1. **A lane plotter.** Use `Y` as a plotted coordinate and `X` as the axis extent. Keep signed and unsigned axes distinct; the signed axes skip zero, while the number space has separate `-0` and `+0` special rows.
2. **A representation-aware browser.** Let a reader select a glyph or radius and see its row fields next to its lane coordinates, with each field labeled by source and axis.
3. **A consistency checker.** Validate that each referenced radius/glyph/step exists and that the record's `R` and `Id` agree with its path. Compare the number and lane data only through an explicit key such as radius and glyph—not by assuming row index equals lane position.
4. **A small state-space exercise.** Treat glyphs and lane steps as nodes/coordinates for a finite graph or animation. State the transition rules separately; the JSON provides coordinates and labels, not a universal transition law.
5. **A physics-data adapter.** A physics application may use lane coordinates as *indices* for a diagram or simulation grid. To interpret them as measured length, time, energy, or frequency, define and document a unit-bearing calibration outside these files. The canonical lane database itself contains no SI units or calibration constants.

## Scope and evidence

The JSON is canonical for this repository's generated outputs; Python and JavaScript implementations are checked against it. That gives a reproducible data contract, not proof of every broader interpretation found in Laegna prose. Keep these categories separate when extending the docs or code:

- **Stored fact:** a field and its value in a canonical JSON file.
- **Derived result:** a calculation whose rule and inputs are explicit and testable.
- **Interpretation or proposal:** a way to use the data that still needs a definition, evidence, or validation.

This distinction is especially important when connecting a discrete code or coordinate system to continuous mathematics or physics.

## Continue through the connected references

- [NumberDatabase.md](./NumberDatabase.md) — canonical row shapes and examples.
- [LaneDatabase.md](./LaneDatabase.md) — SC5N structure and field meanings.
- [NumberSpace.md](./NumberSpace.md) — radius, digit tuples, special rows, and dual orderings.
- [Lanes.md](./Lanes.md) — what the four axes represent in this data model.
- [LaeLane: lane database notes](https://github.com/tambetvali/LaeLane/tree/main/LaneDatums) — larger lane-database context.
- [LaegnaNumberSystems: chapters](https://github.com/tambetvali/LaegnaNumberSystems/tree/main/Chapters) — broader interpretations, with a distinction between established data and exploratory models.
