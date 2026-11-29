#!/usr/bin/env python3
"""Generate the shared golden vectors for every language port.

The ports in `ports/` (Go, C#, Prolog, BASIC) must produce *the same results* as
the canonical implementation. They are not allowed to read JSON, because that
would make each port depend on a JSON parser instead of on the number system.

So this script asks the reference implementation, `Examples/decoder.py`, for the
answers and writes them as plain tab-separated text. Every port's unit test then
reads the same two files and compares its own output against them:

    vectors/digits.tsv    digit functions (value, wave digits, glyphs, hex, bin)
    vectors/chapters.tsv  complete chapters: every row of R=1 and R=2

Why the reference implementation is the right oracle: `Examples/decoder.py` is
the hand-written canonical decoder, and the existing suites already prove it
regenerates `Examples/numbers.json` byte for byte. Ports that match the vectors
therefore match the canonical databases as well.

Regenerate (only when the canonical data really changes):

    python3 ports/vectors/generate_vectors.py

`-` means null: no hex label, no binary label, or "no such column".
"""

from __future__ import annotations

import pathlib
import sys

HERE = pathlib.Path(__file__).resolve().parent
SKYDRIVE = HERE.parents[2]  # ports/vectors -> ports -> DataCore -> LaeGOS-Skydrive
EXAMPLES = SKYDRIVE / "Examples"

sys.path.insert(0, str(EXAMPLES))
import decoder  # noqa: E402  (path must be set up first)


def cell(value: object) -> str:
    """Render one value as a TSV cell; None becomes '-'."""
    if value is None:
        return "-"
    return str(value)


def digit_cases() -> list[list[int]]:
    """Every digit list of length 1..3, plus a few longer ones.

    Lengths 1..3 are exhaustive, so a port that gets the wave permutation or the
    hex pairing wrong cannot pass by luck. The longer cases exercise multi-pair
    hex labels.
    """
    cases: list[list[int]] = []
    for length in (1, 2, 3):
        cases.extend(decoder.countR(length))
    cases.extend(
        [
            [0, 0, 0, 0],
            [1, 2, 3, 0],
            [2, 2, 1, 1],
            [3, 3, 3, 3],
            [1, 0, 2, 3, 0],
            [2, 1, 1, 0, 3],
        ]
    )
    return cases


def write_digits(path: pathlib.Path) -> int:
    rows = [
        "#digits\tlaegnaValue\twaveDigits\twaveValue\tnum2let\tnum2hex\tnum2bin",
    ]
    for digits in digit_cases():
        wave = decoder.WaveweaverDigitsBase4(digits)
        rows.append(
            "\t".join(
                [
                    ",".join(str(d) for d in digits),
                    cell(decoder.LaegnaValueBase4(digits)),
                    ",".join(str(d) for d in wave),
                    cell(decoder.WaveweaverValueBase4(digits)),
                    cell(decoder.num2let(digits)),
                    cell(decoder.num2hex(digits)),
                    cell(decoder.num2bin(digits)),
                ]
            )
        )
    path.write_text("\n".join(rows) + "\n", encoding="utf-8")
    return len(rows) - 1


def write_chapters(path: pathlib.Path) -> int:
    header = (
        "#R\trow\tDecNum\tDecSigned\tDecHex\tDecBin"
        "\tWaveNum\tWaveHex\tWaveBin\tLaegnaNum\tLaegnaHex\tLaegnaBin"
    )
    rows = [header]
    for R in (1, 2):
        for index, row in enumerate(decoder.numberlist(R)):
            decimal, wave, laegna = row["Decimal"], row["Wave"], row["Laegna"]
            rows.append(
                "\t".join(
                    [
                        cell(R),
                        cell(index),
                        cell(decimal.get("Num")),
                        cell(decimal.get("Signed")),
                        cell(decimal.get("Hex")),
                        cell(decimal.get("Bin")),
                        cell(wave.get("Num")),
                        cell(wave.get("Hex")),
                        cell(wave.get("Bin")),
                        cell(laegna.get("Num")),
                        cell(laegna.get("Hex")),
                        cell(laegna.get("Bin")),
                    ]
                )
            )
    path.write_text("\n".join(rows) + "\n", encoding="utf-8")
    return len(rows) - 1


def main() -> int:
    digits_count = write_digits(HERE / "digits.tsv")
    chapters_count = write_chapters(HERE / "chapters.tsv")
    print(f"wrote {digits_count} digit cases -> {HERE / 'digits.tsv'}")
    print(f"wrote {chapters_count} chapter rows -> {HERE / 'chapters.tsv'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
