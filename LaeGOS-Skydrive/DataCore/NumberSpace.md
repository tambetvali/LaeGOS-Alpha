# The Laegna Number Space

This page explains the *abstract* space that every file, script and API in this
repository talks about. If you only want to consume data, read
[NumberDatabase.md](NumberDatabase.md) instead.

## 1. A radius, not a length

Numbers are not written as a run of digits of arbitrary length. A number lives in
a **radius** `R`, and the radius fixes how many digits it has:

| R | digits | finite numbers | rows in the database (`base**R + 4`) |
| --- | --- | --- | --- |
| 0.5 | 1 (binary) | 2 | 6 |
| 1 | 1 | 4 | 8 |
| 2 | 2 | 16 | 20 |
| 3 | 3 | 64 | 68 |
| 4 | 4 | 256 | 260 |

`R` may be fractional, and `base` may differ from 4. The tiny binary chapter
(`R = 0.5`, `base = 2`) exists precisely to prove that: the space is not
"base-4 numbers", it is a *radius-indexed* number space that happens to use
base 4 by default.

The digit length is `max(1, round(R))`. That single rule is what makes `R = 0.5`
well defined, and forgetting it is the classic porting bug (see
[DecoderReference.md](DecoderReference.md#4-enumerating-the-space-countr)).

## 2. Four digits, four glyphs

```
I = 0    O = 1    A = 2    E = 3
```

Every finite number in the space is a tuple of these. `R = 2` therefore contains
`II IO IA IE OI OO OA OE AI AO AA AE EI EO EA EE`.

## 3. Two orderings of the same tuple

The same digit tuple has **two** positions, and both are stored:

* **Laegna value** — plain positional value, plus one (`LaegnaValueBase4`).
* **Wave value** — the Waveweaver variant, where the previous digit is permuted
  before accumulation, plus one (`WaveweaverValueBase4`).

This is the defining feature of the format. A row is not "the number 5"; it is a
slot that may hold a `Wave` entry, a `Laegna` entry, or both, and the two entries
for one tuple usually sit in different rows. DataCore writes each tuple into
both slots:

```js
fullnumbers[WaveweaverValueBase4(num) - 1].Wave   = { Num: num2let(num), Digits: num };
fullnumbers[LaegnaValueBase4(num) - 1].Laegna     = { Num: num2let(num), Digits: num };
```

So a consumer that wants "numbers in natural order" reads the `Laegna` column, a
consumer that wants "numbers in wave order" reads `Wave`, and a consumer that
wants the relationship reads the row.

## 4. The four special rows

Beyond the finite tuples, every chapter carries four rows that have no digits:

| Glyph | Meaning | Decimal label |
| --- | --- | --- |
| `W` repeated `R` times | negative infinity | `Num: "0"`, `Signed: "-inf"` |
| `V` repeated `R` times | negative zero | `Num: half + 0.5`, `Signed: "-0"` |
| `U` repeated `R` times | positive zero | `Num: half + 0.5`, `Signed: "+0"` |
| `∩` repeated `R` times | positive infinity | `Num: "2inf"`, `Signed: "+inf"` |

`half = base ** R / 2`. The two zeros deliberately share the same decimal label:
they are the same value approached from two sides, which is why both exist.

## 5. How the decimal side is laid out

For `R = 1` the eight rows of `numbers.json` are, in order:

```json
{"Decimal":{"Num":"0","Signed":"-inf"},"Wave":{"Num":"W"},"Laegna":{"Num":"W"}}
{"Decimal":{"Num":"1","Signed":"-8"},"Wave":{"Num":"I","Digits":[0]},"Laegna":{"Num":"I","Digits":[0]}}
{"Decimal":{"Num":"2","Signed":"-7"},"Wave":{"Num":"O","Digits":[1]},"Laegna":{"Num":"O","Digits":[1]}}
{"Decimal":{"Num":2.5,"Signed":"-0"},"Wave":{"Num":"V"},"Laegna":{"Num":"V"}}
{"Decimal":{"Num":2.5,"Signed":"+0"},"Wave":{"Num":"U"},"Laegna":{"Num":"U"}}
{"Decimal":{"Num":"3","Signed":"+1"},"Wave":{"Num":"A","Digits":[2]},"Laegna":{"Num":"A","Digits":[2]}}
{"Decimal":{"Num":"4","Signed":"+2"},"Wave":{"Num":"E","Digits":[3]},"Laegna":{"Num":"E","Digits":[3]}}
{"Decimal":{"Num":"2inf","Signed":"+inf"},"Wave":{"Num":"∩"},"Laegna":{"Num":"∩"}}
```

Reading the rules off that block:

* `Decimal.Num` counts the negative side `1 .. half`, then the two zeros as
  `half + 0.5`, then the positive side `half + 1 ..`.
* `Decimal.Signed` is the human-facing sign: `-8, -7` on the negative side of
  `R = 1`, `+1, +2` on the positive side, and `-inf / +inf` at the ends.
* The negative side is anchored to a fixed decimal frame (`-8 … -1`), so a
  chapter shows the first `half` entries of that frame rather than rescaling.
* `Decimal.Hex` / `Decimal.Bin` carry the plain decimal index in glyph form;
  the `Wave` / `Laegna` slots carry the digit-derived glyphs.

## 6. Glyph columns are derived, not stored twice

Each slot carries up to four fields:

| Field | Meaning |
| --- | --- |
| `Num` | The glyph string for the tuple, e.g. `"IO"`. |
| `Digits` | The raw tuple, e.g. `[0, 1]`. |
| `Hex` | Two digits collapsed into one hex glyph, or `null` when the radius is odd. |
| `Bin` | Each digit expanded into two binary glyphs. |

`Hex` is `null` far more often than not, because a half pair has no hex glyph.
That is expected, not missing data.

## 7. Extensions keep the base canonical

The base export stops at the three columns above. Everything richer — floats,
octaves, visual scaling — is added by the extension layer *on top of* the same
rows, so the original file stays exactly as the hand-written decoder produced it.
That separation is the whole point of `extensions.py`; see
[ExtensionsReference.md](ExtensionsReference.md).

## 8. Why the space is interesting

The space is a coordinate system in which:

* one abstract tuple has two orderings (Wave and Laegna);
* zero is two distinct rows;
* the ends are explicit infinities rather than overflow;
* a radius can be fractional, so the binary chapter is a first-class citizen.

Anything you build on top — a database, a graph, an animation, a test suite —
should preserve those four properties, because they are what the canonical files
assert.

## Next

* [NumberDatabase.md](NumberDatabase.md) — the files themselves, row by row.
* [Lanes.md](Lanes.md) — the four axes that organise the space.
* [DecoderReference.md](DecoderReference.md) — the functions that generate it.
* [ExtensionsReference.md](ExtensionsReference.md) — the layer that enriches it.
