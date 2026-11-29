# Go port

**Compiler:** Go 1.21 or newer. The module declares `go 1.21`; no third-party
packages are used, so `go test` works offline.

```bash
# from this folder
go test -v ./...
```

If the sandbox or CI has no writable home directory, Go fails with
`failed to initialize build cache`. Point the cache somewhere writable:

```bash
export GOCACHE=/tmp/gocache GOPATH=/tmp/gopath HOME=/tmp
go test -v ./...
```

## Files

| File | Purpose |
| --- | --- |
| `laegna.go` | The port. Exports `Column`, `Row`, `LaegnaValueBase4`, `WaveweaverDigitsBase4`, `WaveweaverValueBase4`, `Num2Let`, `Num2Hex`, `Num2Bin`, `ExtremeBin`, `LaegnaWaveHexLabel`, `DecimalHexLabel`, `DecimalBinLabel`, `NumberList`, `CountR`, and the digit/hex/bin tables. |
| `laegna_test.go` | The equivalence tests. |
| `go.mod` | Module declaration, no dependencies. |

## What the tests prove

1. `TestDigitVectors` — every digit string of length 1–3 against
   `../vectors/digits.tsv`: values, wave permutation, letters, hex and binary
   labels, including the null cases.
2. `TestChapterVectors` — the complete radius-1 and radius-2 chapters against
   `../vectors/chapters.tsv`, all twelve cells per row.
3. `TestCanonicalDatabase` — reads the canonical `Examples/numbers.json` and
   compares every chapter it contains, row by row and cell by cell. This is the
   strongest check: it is the database the rest of the project uses, not a
   reduced sample.

The third test is why this port is marked verified in `../README.md`: it proves
equivalence with the canonical database, not merely with hand-copied values.

## Reading the code

`Column` carries `Num`, `Digits`, the optional `Signed` label, and `Hex`/`Bin`
together with `HasHex`/`HasBin`. Those flags exist because the canonical
databases store `null` for a label that does not exist — an odd radius has no
hex label, and a fractional decimal has no whole-number labels. Collapsing null
into `""` would make the database comparison meaningless.

`NumberList(R)` builds `4**R + 4` rows in canonical order: negative infinity,
the negative half, the two zeros (`V` and `U` sharing the half-way decimal
value), the positive half, then positive infinity. The Wave column is placed by
`WaveweaverValueBase4` and the Laegna column by `LaegnaValueBase4`, which is
exactly what makes the two orderings visible side by side.

Nothing here is a new feature. If you want to extend the number space, do it in
`DataCore/src/extensions.js` and port that separately — see
`DataCore/AIExtensionGuide.md`.
