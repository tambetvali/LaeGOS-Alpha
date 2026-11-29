# Prolog port

**Runtime:** SWI-Prolog 7.4 or newer. The test suite uses `library(plunit)` and
`split_string/4`, both of which ship with SWI-Prolog; nothing else is needed.

```bash
# from this folder
swipl -g run_tests -t halt test_laegna.pl
```

The command exits with status 0 when every vector matches and 1 otherwise, so it
works in a shell script or Makefile. To poke at the predicates interactively:

```bash
swipl laegna.pl
?- laegna_value_base4([1,0], V).
?- waveweaver_digits_base4([1,2,3], W).
?- number_list(1, Rows).
```

## Files

| File | Purpose |
| --- | --- |
| `laegna.pl` | The port: digit values, the Waveweaver permutation, the label predicates and `number_list/2`. |
| `test_laegna.pl` | `plunit` blocks that compare this port against the shared vectors. |

## Why Prolog is a good fit here

The number space is defined by relations, not by loops: "this digit list has this
value", "this glyph string has this label". In Prolog those are predicates that
can be read in either direction, which makes the specification itself testable.
`number_list/2` builds a chapter, and the test then compares the built row with
the canonical row cell by cell.

## Null handling

Where the databases store `null` — no hex label for an odd radius, no
whole-number labels for a fractional decimal — the corresponding predicate simply
**fails**. That is the Prolog way of saying "there is no such value", and the
test asserts the failure rather than inventing a placeholder.

## Reading the code

`laegna_value_base4/2` is 1-based positional value (`[0]` is 1, `[1,0]` is 5).
`waveweaver_digits_base4/2` applies the permutation that depends on the previous
**input** digit: when that digit is 1 or 2, the current digit is swapped 1↔2 and
then mapped 0→1, 1→0, 2→3, 3→2, in that order. `number_list/2` emits the rows in
canonical order: negative infinity, the negative half, `V` and `U` sharing the
half-way decimal, the positive half, positive infinity.

If you use GNU Prolog or SICStus, replace `split_string/4` and the `plunit`
blocks; the predicates themselves are plain ISO-style Prolog.

This is a translation of `DataCore/src/decoder.js`. Extensions belong in
`DataCore/src/extensions.js`; see `DataCore/AIExtensionGuide.md`.
