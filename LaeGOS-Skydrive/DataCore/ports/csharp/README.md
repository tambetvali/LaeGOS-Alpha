# C# port

**Compiler:** .NET 8 SDK (`dotnet run`), or Mono / Roslyn (`mcs` / `csc`).
`Laegna.cs` deliberately avoids newer language features so that it compiles with
older Mono too; the project file targets `net8.0`.

```bash
# with the .NET SDK, from this folder
dotnet run

# with Mono, no project file needed
mcs -out:Laegna.exe Laegna.cs && mono Laegna.exe
```

The program prints a summary line and exits with status 0 when every vector
matches, 1 otherwise. `dotnet run` therefore works as a CI step without any test
framework or NuGet package.

## Files

| File | Purpose |
| --- | --- |
| `Laegna.cs` | The port and its self-test in one file. |
| `Laegna.csproj` | .NET 8 console project, `InvariantGlobalization` on so number formatting never depends on the machine's locale. |

## What the self-test proves

It reads `../vectors/digits.tsv` and `../vectors/chapters.tsv` — the vectors
generated from the canonical Python decoder — and compares every cell. That is
the same evidence the Go port is checked against, so a difference between the
two ports shows up as a failing vector rather than as a silent divergence.

The vectors are searched in `../vectors`, `../../vectors`, `vectors` and
`DataCore/ports/vectors`, so the program also runs from the repository root.

## Reading the code

`Column` keeps `Hex`/`Bin` together with `HasHex`/`HasBin` flags. The canonical
databases store `null` where a label does not exist, and the flags keep that
distinction instead of turning it into an empty string.

`NumberList(int R)` returns `4**R + 4` rows: negative infinity, the negative
half (decimal counts from 1 while the sign runs from -8), the two zeros `V` and
`U` sharing the half-way decimal value, the positive half, and positive
infinity. Wave and Laegna columns are placed by their own orderings.

This is a translation of `DataCore/src/decoder.js`, not an extension of it. New
number features belong in `DataCore/src/extensions.js`; see
`DataCore/AIExtensionGuide.md`.
