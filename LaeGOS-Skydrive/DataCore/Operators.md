# Operators — the four glyphs as arithmetic

The authoritative text on Laegna operators is **`RanksAndOperators/Operators.md`**
(written by the project author). This page does not replace it: it is the
navigation and implementation note — what the operators are, how they line up
with the digits this library already decodes, and which parts have code.

Read the canonical prose first, then come back here for the mapping.

---

## 1. The four etalon operators

| Glyph | Operation | Sign class |
| --- | --- | --- |
| `I` | division | internal — "imaginary minus" (i−) |
| `O` | subtraction | internal — real minus (−) |
| `A` | addition | external — real plus (+) |
| `E` | multiplication | external — "imaginary plus" (i+) |

The four etalon operators were synchronised with their Euclidean counterparts,
so on ordinary numbers they give the ordinary answers.

### They are the base-4 digits

These are the **same four letters the decoder uses as base-4 digits**
(`DIGIT_LETTERS = I, O, A, E` in `src/decoder.js`), and the signed coordinates
recorded in the lane database are exactly the operator values:

```
R = 1, Signed axis:   I → -2,   O → -1,   A → +1,   E → +2
```

So an operator is not a separate symbol table bolted onto the number system — it
*is* a number in the space, and the same glyph carries the same coordinate
whether you read it as a digit or as an operation. That identity is why the
canonical text can say the operators are "literally numbers -2, -1, 1 and 2".

## 2. Internal and external

* **Internal operations:** division (`i−`) and subtraction (`−`).
* **External operations:** multiplication (`i+`) and addition (`+`).

The split becomes load-bearing as the space gains structure: at scalar level the
opposition sits between the central signs, at vector level it is the first centre
that cancels multiplication, and at matrix level it moves between the *internal*
and *external* signs, which matrix space then balances.

## 3. Spaces and the primes

The canonical text writes `Space″` (double prime) for projection into the final
three-channel realm and `Space′` (single prime) for specialisation — taking a
projection back. The banded reading is:

| Notation | Space |
| --- | --- |
| `Space″ = Space^{0.5}` | log-space |
| `Space″ = Space^{1}` | central space |
| `Space″ = Space^{2}` | exp-space |

Each of the three bands is exponentised **separately**, so the operational space
stays optimal and the connectors between spaces remain linear. That is the reason
the whole system does not simply "go to exponent" as one block.

> The primes are notation in the prose, not a field in any database here. No JSON
> file in this repository stores a prime marker; do not look for one.

## 4. Modified operators — specified, not implemented

The canonical text describes operators beyond the four etalon ones:

| Form | Meaning in the text |
| --- | --- |
| `Z+`, `Y+` | infinite zoom in/out, with each metapart (union of two, or one) reprojected optimally |
| `+.-++-` | operator using floating-point digits |
| `+++-+` | multi-digit operator |

**Status: not implemented** in DataCore or DataServer. Only the four etalon
operators exist as code, and there only in their digit reading — nothing in this
repository performs arithmetic on them yet. Treat the modified forms as
specification for future work; [Roadmap.md](Roadmap.md) tracks that gap.

## 5. Ranks

`RanksAndOperators/README.md` places the same four glyphs as limits:

| Glyph | Limit |
| --- | --- |
| `I` | limit at −infinity (shares one tesimal with the previous octave) |
| `O` | limit at −0 (minus infinitesimal ends) |
| `A` | limit at +0 (plus infinitesimal ends) |
| `E` | limit at +infinity (shares one tesimal with the next octave) |

with the three base octaves `Z` (logarithmic, scalar, zero-centric), `X` (linear,
vector, one-centric) and `Y` (exponential, matrix, two/four-centric), and
combinatoric complexity 1 → 2 → 4 → … per level.

These ranks are a conceptual grouping of the same digit data. The JSON databases
in this repository carry digits, lanes and coordinates; they do not carry rank
labels, so a consumer that needs ranks must derive them.

## 6. Where to read what

| Question | File |
| --- | --- |
| What the operators are, in the author's own words | `RanksAndOperators/Operators.md` |
| Ranks, octaves, the structure of zero | `RanksAndOperators/README.md` |
| The digit ↔ letter table the code actually uses | [DecoderReference.md](DecoderReference.md) |
| Signed coordinates per radius and glyph | [LaneDatabase.md](LaneDatabase.md), [Lanes.md](Lanes.md) |
| The geometry of the space itself | [NumberSpace.md](NumberSpace.md) |

## 7. Editing rule

`RanksAndOperators/Operators.md` is the author's canonical text and must not be
reworded to match this page. If the two ever disagree, the prose wins and this
page is the thing to fix.

## Next

* [NumberSpace.md](NumberSpace.md) — the space the operators act in.
* [DecoderReference.md](DecoderReference.md) — glyphs to values.
* [Roadmap.md](Roadmap.md) — including operator arithmetic, which is still open.
