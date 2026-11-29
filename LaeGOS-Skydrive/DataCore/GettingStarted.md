# Getting started with the Laegna number system

This repository holds a complete, tested number system. You can approach it in
three ways, and you only need one of them to get going. Pick the row that sounds
like you, follow its path, and stop when you have what you came for.

| You want to… | Start at | You will need |
| --- | --- | --- |
| **Use the numbers** in your own project or calculator | [Path 1](#path-1--use-the-numbers) | Nothing installed |
| **Understand** what a Laegna number is | [Path 2](#path-2--understand-the-system) | Nothing installed |
| **Implement or extend** the system | [Path 3](#path-3--implement-or-extend-it) | Node 18+ and Python 3 |

Every path assumes the same thing: the JSON files are the specification. The
Python and JavaScript code exists to reproduce them, not to define them.

---

## Path 1 — Use the numbers

You do not need to understand the internals to read the data.

1. Open the [Examples index](../Examples/index.html) and look at
   [`lanes.json`](../Examples/lanes.json) — it is small and readable.
2. Open [`numbers.json`](../Examples/numbers.json) to see the decoded rows.
3. Read [NumberDatabase.md](./NumberDatabase.md) alongside them: every field in
   every canonical file is explained there, including the tiny binary database
   row by row.
4. Need the same values in your own language? Read
   [DecoderReference.md](./DecoderReference.md) — it describes the transformation
   in prose, so it is portable to any language, not just Python or JavaScript.

You can also query the running server instead of parsing files:

```bash
cd LaeGOS-Skydrive/DataServer
npm start                      # then open http://localhost:3000
```

The API exposes each database as JSON and can regenerate them live so you can
see the data and its checksum side by side. The endpoint list is in the
[DataServer README](../DataServer/README.md).

---

## Path 2 — Understand the system

Read these four pages in order. Each one is short and links onward.

1. **[NumberSpace.md](./NumberSpace.md)** — what a Laegna number is, and what the
   radius `R` means.
2. **[Lanes.md](./Lanes.md)** — the four SC5N axes.
3. **[Operators.md](./Operators.md)** — the four etalon operators as base-4
   digits: `I = -2`, `O = -1`, `A = +1`, `E = +2`, and their lane coordinates.
4. **[LaneDatabase.md](./LaneDatabase.md)** — the lane database itself,
   documented in full.

If you prefer the author's original framing, [laegna.md](../Examples/laegna.md)
and [laegnawaves.md](../Examples/laegnawaves.md) are the source texts these
pages summarize.

The one-sentence version: Laegna numbers are base-4 values whose digits are
operators, indexed by a radius that grows outward from zero, so a single number
can carry direction, magnitude and wave structure at once.

---

## Path 3 — Implement or extend it

### Run the tests first

From the repository root:

```bash
npm test
```

From the server folder, the same suites:

```bash
cd LaeGOS-Skydrive/DataServer
npm run test:all
```

Nothing needs installing: the server uses Node built-ins only, and the Python
suite uses `pytest`.

What passing means: `decoder.py` and `extensions.py` regenerate every canonical
JSON file in `Examples/` byte for byte, and the JavaScript `DataCore` library
reproduces `numbers.json`, `numbers.bin.json` and `complete.json` exactly. If you
change an algorithm and these fail, the algorithm moved away from canonical
output — that is the intended alarm.

### Then read how it is built

1. **[DecoderReference.md](./DecoderReference.md)** — the decoding pipeline, and
   the `decoder.py` ↔ `decoder.js` contract, function by function.
2. **[ExtensionsReference.md](./ExtensionsReference.md)** — how `extensions.py`
   adds Bounds, Float, Octave and Order features on top of the canonical rows
   without rewriting them, and how `complete.json` stays canonical.
3. **[Contributing.md](./Contributing.md)** — setup, the rules for canonical
   data, and the workflow for adding an extension.
4. **[Roadmap.md](./Roadmap.md)** — the development plan and the open questions
   worth picking up.

### The rule that keeps the project coherent

Canonical files — `numbers.json`, `numbers.bin.json`, `complete.json`,
`lanes.json`, `octaves.json` — are shared data. Never regenerate them casually to
make a test pass. If a change genuinely alters them, that is a specification
change and belongs in a separate commit with the reasoning written down. The
JavaScript implementation may differ from the Python one internally; the data it
produces may not.

---

## Finding the address of any page

Every index page in this project builds its own addresses from its folder path,
so the same rule works everywhere:

| Where you are looking | GitHub | Deployed |
| --- | --- | --- |
| Any file | `https://github.com/tambetvali/LaeGOS-Alpha/blob/main/<path>` | `https://x00zkotiw3.dev.onappjet.com/<path>` |
| Any folder | `https://github.com/tambetvali/LaeGOS-Alpha/tree/main/<path>` | `https://x00zkotiw3.dev.onappjet.com/<path>/` |
| Mirrored copy | — | `https://spireason.neocities.org/LaeGOS-Alpha/<path>` |

For example, this file is
`LaeGOS-Skydrive/DataCore/GettingStarted.md`, so it lives at
<https://github.com/tambetvali/LaeGOS-Alpha/blob/main/LaeGOS-Skydrive/DataCore/GettingStarted.md>
and reads best on GitHub, which renders Markdown. Served directly, `.md` files
download or display as plain text; the HTML indexes beside them exist so
browsing works without a Markdown viewer.

## Indexes

- [DataCore index](./index.html) — every document in this folder, with both a
  local and a GitHub link per page.
- [DataServer index](../DataServer/index.html) — the server, its API and its test
  suites.
- [Examples index](../Examples/index.html) — the canonical databases.
- [DataFiles.md](./DataFiles.md) — every JSON data file in the repository, including the colour-coding and `DataRfx` datasets, and the tests that check them.
- [AIExtensionGuide.md](./AIExtensionGuide.md) — the structural rule for extending the system (frozen decoder, additive passes), written for AI agents and humans alike.
- [Repository start](../../README.md) — the project overview.
