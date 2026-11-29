# BASIC port

**Compiler:** FreeBASIC 1.10+ **or** QB64 Phoenix Edition. Plain QBasic and
`bwbasic` will **not** run this file: it uses `FUNCTION`/`SUB`, `TYPE ... END
TYPE` and dynamic arrays.

```bash
# FreeBASIC, from this folder
fbc laegna.bas -x laegna && ./laegna

# QB64 Phoenix Edition
qb64 -x laegna.bas && ./laegna
```

The program prints a summary and exits with status 0 when every vector matches,
1 otherwise.

## Files

| File | Purpose |
| --- | --- |
| `laegna.bas` | The port and its self-test, one file, no includes. |

## What the self-test proves

It reads `../vectors/digits.tsv` and `../vectors/chapters.tsv` — the vectors
generated from the canonical Python decoder — and compares every cell, so the
BASIC results are checked against the same evidence as the Go and C# ports. The
files are looked up in `../vectors`, `../../vectors`, `vectors` and
`DataCore/ports/vectors`, so it also runs from the repository root.

## Notes specific to BASIC

- **The infinity glyph.** Positive infinity is `U+2229` (intersection). BASIC
  strings are byte oriented here, so that glyph is three UTF-8 bytes wide. The
  program builds it once with `Chr()` and treats it as a single unit everywhere,
  otherwise the "even run of one special glyph" rule would count bytes instead
  of glyphs and produce wrong labels.
- **Null.** The vectors write `-` for null, and the port uses `""` internally;
  the comparison maps one to the other explicitly, so a missing label can never
  be mistaken for a real value.
- **Signs.** `Hex()` and `Bin()` in FreeBASIC return two's-complement for
  negative numbers, so the decimal labels are built by taking the absolute value
  and prepending `-`.

## Reading the code

`LaegnaValueBase4` is 1-based positional value (`[0]` is 1, `[1,0]` is 5).
`WaveDigit` applies the Waveweaver permutation given the previous **input**
digit: for a previous digit of 1 or 2, swap 1↔2 and then map 0→1, 1→0, 2→3, 3→2.
`NumberList` emits `4^R + 4` rows in canonical order: negative infinity, the
negative half, `V` and `U` sharing the half-way decimal, the positive half,
positive infinity.

This is a translation of `DataCore/src/decoder.js`. Extensions belong in
`DataCore/src/extensions.js`; see `DataCore/AIExtensionGuide.md`.
