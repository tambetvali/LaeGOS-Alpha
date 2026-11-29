# Decoder Reference — `decoder.py` ↔ `decoder.js`

The decoder turns the *abstract* Laegna number space into concrete files: it
walks a radius `R`, produces every base-4 digit tuple, assigns each tuple a
Wave row and a Laegna row, and renders the glyph columns (`Num`, `Hex`, `Bin`).

There are two implementations of the same contract:

| Implementation | Path | Role |
| --- | --- | --- |
| Python (hand-written, canonical) | `LaeGOS-Skydrive/Examples/decoder.py` | Original. Defines the format. |
| JavaScript (DataCore) | `LaeGOS-Skydrive/DataCore/src/decoder.js` | Port used by DataServer, DataCode, DataGfx and third-party code. |

**The JSON databases are the specification.** Both implementations are checked
against them by automated tests, so if this document and a test ever disagree,
the test wins and this document is a bug.

---

## 1. The digit alphabet

```
0 → I    1 → O    2 → A    3 → E
```

```js
DIGIT_LETTERS          // ["I", "O", "A", "E"]
num2let([0, 1, 2, 3])  // "IOAE"
num2let(0)             // "I"     (a single digit is accepted)
```

Python: `num2let(digits)` takes a list. JavaScript also accepts a bare number,
because the special rows need a single glyph.

## 2. Positional value

Two different positional interpretations exist, both **1-based** (the `+ 1` is
what makes the space start at one rather than zero):

| Function | Meaning |
| --- | --- |
| `LaegnaValueBase4(digits)` | Plain base-4 positional value, plus one. |
| `WaveweaverValueBase4(digits)` | The Wave variant: the previous digit is permuted before accumulation, plus one. |
| `WaveweaverDigitsBase4(digitsin)` | The digit list that the Wave value corresponds to. |

```js
LaegnaValueBase4([0])       // 1
LaegnaValueBase4([1, 0])    // 5    (1*4 + 0, + 1)
LaegnaValueBase4([1, 1, 2]) // 23   (1*16 + 1*4 + 2, + 1)
```

`LaegnaValueBase4` and `WaveweaverValueBase4` disagree on purpose: the Laegna
index and the Wave index of the *same* digit tuple are different rows of the
database. `numberList` writes each tuple into both rows.

## 3. Column encodings

### 3.1 Hex column — two digits collapse into one glyph

`HEX_TABLE[first][second]`:

| | 0 | 1 | 2 | 3 |
| --- | --- | --- | --- | --- |
| **0** | K | J | I | L |
| **1** | Q | P | O | P |
| **2** | C | B | A | B |
| **3** | G | F | E | F |

```js
num2hex([0, 0]) // "K"
num2hex([0])    // null   — a half pair has no glyph
```

`normalizeDigits` first flattens cells that were stored as `[row, col]` pairs,
keeping only the column, so already-collapsed data can be re-encoded.

### 3.2 Binary column — one digit expands into two glyphs

`BIN_TABLE` maps each Laegna digit to two binary glyphs (`1 → "O"`, `2 → "A"`):

| Digit | Glyph | Binary |
| --- | --- | --- |
| 0 | I | `OO` |
| 1 | O | `OA` |
| 2 | A | `AO` |
| 3 | E | `AA` |

```js
num2bin([0, 1, 2, 3]) // "OOOOAOAOAA"? — see the tests; pairing is per digit
extreme_bin("W")      // "WW"  — repeats a label (used for the ±infinity rows)
```

### 3.3 Decimal labels

`decimal_hex_label(n)` and `decimal_bin_label(n)` produce the `Hex` / `Bin`
glyph for a plain decimal index. They are what let a reader move between the
decimal side (`Decimal.Num`, `Decimal.Signed`) and the glyph side of the same
row.

## 4. Enumerating the space: `countR`

```python
def countR(R=1, prefix=None):        # generator of digit tuples
```

```js
countR(R, prefix = [], base = 4)     // array of digit tuples
```

* The digit length is `max(1, round(R))`, so the tiny binary chapter
  (`R = 0.5`, `base = 2`) gets exactly one binary digit and two tuples.
* Tuples are emitted in lexicographic order, most significant digit first.
* `4 ** R` slots: `R=1 → 4`, `R=2 → 16`, `R=3 → 64`, `R=4 → 256`.

> **Fractional radii matter.** The canonical script allocates `4 ** R` rows, and
> `Examples/numbers.bin.json` uses `R = 0.5`. A port that loops
> `for (dig = 0; dig < 4; dig++)` and recurses on `R - 1` recurses forever on
> that chapter. DataCore's version fixes this by rounding the digit length and
> taking the base as a parameter.

## 5. Hex labels for glyph strings: `laegnaWaveHexLabel`

Applied in this order:

1. A run of **one repeated special glyph** (`W`, `V`, `U`, `∩`) collapses to half
   as many glyphs: `"WW" → "W"`, `"WWWW" → "WW"`.
2. An odd `R` has no hex label at all — it is a half pair, so the result is
   `null`.
3. Otherwise the glyphs are converted back to digits and paired through
   `num2hex`.

Consequences that the tests pin down:

| Input | R | Result |
| --- | --- | --- |
| `"W"` | 1 | `null` |
| `"WW"` | 2 | `"W"` |
| `"WWWW"` | 4 | `"WW"` |
| `"IO"` | 2 | `"J"` |

## 6. Row layout: `numberList`

`numberList(R, base = 4)` returns `base ** R + 4` rows in this fixed order:

```
[0]                       W  repeated R times   →  −infinity
[1 .. half]               negative side         →  half rows
[half + 1]                V  repeated R times   →  −0
[half + 2]                U  repeated R times   →  +0
[half + 3 .. half + 2 + half]  positive side    →  half rows
[last]                    ∩  repeated R times   →  +infinity
```

where `half = base ** R / 2`. So the count is `2 * half + 4 = base ** R + 4`,
which is exactly what `numbers.json` stores (`4+4=8`, `16+4=20`, `64+4=68`,
`256+4=260`).

Each row is an object with three slots:

```json
{ "Decimal": {}, "Wave": {}, "Laegna": {} }
```

and every tuple is written into **two** different rows:

```js
fullnumbers[WaveweaverValueBase4(num) - 1].Wave   = { Num: num2let(num), Digits: num };
fullnumbers[LaegnaValueBase4(num) - 1].Laegna     = { Num: num2let(num), Digits: num };
```

That is the whole trick of the format: one abstract tuple, two orderings, one
file.

## 7. `Rib` — the bound frame

```js
new Rib(R, base = 4).toJson()  // { R, base, B, numbers }
```

`Rib` builds the frame that the graphics and animation layers need: the four
special anchors and the value range of the chapter. The anchors are expressed as
`(row, value)` pairs:

| Anchor | Row | Value |
| --- | --- | --- |
| `W` | `0` | `-halfB - 2` |
| `V` | `halfB` | `-1` |
| `U` | `halfB + 1` | `+1` |
| `UU` | `B` | `halfB + 2` |

with `B = base ** R` and `halfB = B / 2`. These anchors are what
`complete.json`'s `Bounds` block and the `animation.json` chapters consume.

## 8. `MathScript` — the database builder

```js
new MathScript([1, 2, 3, 4], 4).toJson()
// {
//   meta: { version: 1, description: "Laegna / Waveweaver number system export" },
//   chapters: [ { R, base, numbers }, ... ]
// }
```

`MathScript` is the canonical generator of `Examples/numbers.json`. It is the
function to call when you want a database from scratch:

```js
import { MathScript } from "../DataCore/src/index.js";
const db = new MathScript([1, 2, 3, 4], 4).toJson();
```

## 9. Python ↔ JavaScript parity table

| `decoder.py` | `decoder.js` | Notes |
| --- | --- | --- |
| `LaegnaValueBase4` | `LaegnaValueBase4` | same |
| `WaveweaverValueBase4` | `WaveweaverValueBase4` | same |
| `WaveweaverDigitsBase4` | `WaveweaverDigitsBase4` | same |
| `num2let` | `num2let` | JS also accepts a bare digit |
| `normalize_digits` | `normalizeDigits` | same |
| `num2hex` | `num2hex` | `None` → `null` |
| `num2bin` | `num2bin` | same |
| `extreme_bin` | `extremeBin` | same |
| `decimal_hex_label` | `decimalHexLabel` | same |
| `decimal_bin_label` | `decimalBinLabel` | same |
| `countR` | `countR` | generator vs array; JS adds `base` |
| `laegna_wave_hex_label` | `laegnaWaveHexLabel` | same |
| `numberlist` | `numberList` | JS adds `base` |
| `Rib` | `Rib` | same shape |
| `MathScript` | `MathScript` | same output |

## 10. Verify it yourself

```bash
# JavaScript port against the canonical JSON files
cd LaeGOS-Skydrive/DataServer && node --test test/

# Hand-written Python against the same files
pytest LaeGOS-Skydrive/DataServer/test/python -q
```

Both suites must stay green. If you change the decoder, change the tests only
when the *canonical JSON* changed too — never to make a difference disappear.
