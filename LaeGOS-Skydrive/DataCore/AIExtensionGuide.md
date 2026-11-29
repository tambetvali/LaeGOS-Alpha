# For AI agents and new contributors: how to extend this system

This page is written for an AI assistant (or a human) who has been handed this
repository and asked to *add something* to the Laegna number system. Read it
before editing. It explains the one structural rule that keeps this project
testable, where the canonical data lives, and the exact loop for changing
anything.

---

## 1. The structural rule: the decoder is frozen, the extensions grow

The system is deliberately split in two layers, and the split is the reason the
project can be extended without breaking.

| Layer | File | Status | What it owns |
| --- | --- | --- | --- |
| Decode | `LaeGOS-Skydrive/Examples/decoder.py` | **Canonical and frozen** | Turning abstract Laegna number space into the stored format: digits, glyphs, values, wave values, hex/bin labels, the number list for a radius, the `Rib` bounds, `MathScript`. |
| Extend | `LaeGOS-Skydrive/Examples/extensions.py` | **The place to add things** | Everything layered on top of a decoded result: bounds, floats, octaves, decimal glyphs, ordering. |
| JS mirror | `LaeGOS-Skydrive/DataCore/src/decoder.js`, `.../extensions.js` | Must stay in step with the Python | The same two layers, so browser and Node code can use them. |

**Rule:** add new number features to the extensions layer. Do not "improve" the
decoder to make a new feature convenient.

**Recalculation is allowed, and usually correct.** An extension pass may redo
work the decoder already did — recompute a bound, re-derive a digit value,
re-walk the row list. That is not waste, it is isolation. A pass that recomputes
what it needs:

- cannot be broken by a change in another pass;
- can be tested on its own against the canonical JSON;
- leaves the decoded output byte-identical, so `numbers.json` stays canonical;
- keeps every existing database valid when a new feature is switched off.

Prefer a few redundant calculations over a clever shared mutable structure that
couples passes together. The cost is a few milliseconds; the benefit is that a
bug stays inside the pass that has the bug.

---

## 2. Where the canonical things are

Nothing below is generated output you may freely regenerate. These files are the
specification; the code is checked against them.

### Canonical generators (the reference implementations)

| Path | Role |
| --- | --- |
| `LaeGOS-Skydrive/Examples/decoder.py` | The hand-written decoder. Source of truth for decode behaviour. |
| `LaeGOS-Skydrive/Examples/extensions.py` | The hand-written extension layer. Source of truth for pass behaviour and pass order. |

Key entry points in `decoder.py`: `LaegnaValueBase4`, `WaveweaverValueBase4`,
`WaveweaverDigitsBase4`, `num2let`, `normalize_digits`, `num2hex`, `num2bin`,
`extreme_bin`, `decimal_hex_label`, `decimal_bin_label`, `countR`,
`laegna_wave_hex_label`, `numberlist`, and the `Rib` and `MathScript` classes.

Key entry points in `extensions.py`: the pass classes `ExtChapterBounds`,
`ExtChapterOrder`, `ExtFloat`, `ExtOctave`, `ExtAnimator`, the pipeline class
`ApplyExtensions`, and the driver `process_numbers_json`.

### Canonical databases (the fixtures every implementation is checked against)

| Path | Holds |
| --- | --- |
| `LaeGOS-Skydrive/Examples/complete.json` | The complete database: base rows with the extension passes applied. Canonical — it should not drift. |
| `LaeGOS-Skydrive/Examples/numbers.json` | The decoded rows. |
| `LaeGOS-Skydrive/Examples/numbers.bin.json` | The small binary database. |
| `LaeGOS-Skydrive/Examples/lanes.json` | The lane table, including the operators `I=-2, O=-1, A=+1, E=+2`. |
| `LaeGOS-Skydrive/Examples/octaves.json` | The octave table. |
| `LaeGOS-Skydrive/Examples/animation.json` | Data for the animation example. |

Field-by-field documentation is in `NumberDatabase.md`; the lane tables are in
`Lanes.md`, `LaneDatabase.md` and `Operators.md`.

### The machinery that checks them

| Path | Role |
| --- | --- |
| `LaeGOS-Skydrive/DataServer/src/databases.js` | `DATABASE_FILES` and `DOC_FILES` maps, `loadDatabase`, `loadDoc`, `listDatabases`, `listDocs`, `listExampleFiles`. Add a new canonical file here so the API can serve it. |
| `LaeGOS-Skydrive/DataServer/src/compatibility.js` | `regenerateNumbers`, `regenerateBin`, `regenerateComplete`, `deepDiff`, `runAllChecks`. This is what proves the generators still reproduce the JSON. |
| `LaeGOS-Skydrive/DataServer/test/compatibility.test.js` | 26 `node:test` cases over the databases and the operator mapping. |
| `LaeGOS-Skydrive/DataServer/test/python/test_canonical_python.py` | 20 `pytest` cases that run the real `decoder.py` and `extensions.py`. |
| `LaeGOS-Skydrive/DataCore/src/extensions.js` | `extensionPipeline`: the ordered pass list, each entry `{id, source, description, requires, apply}`. |

Run everything with `npm test` from the repository root (it runs both suites), or
`npm run test:js` / `npm run test:py` for one.

---

## 3. The extension pipeline

The passes run in this order, and each entry names the Python class it mirrors:

| id | source | requires |
| --- | --- | --- |
| `bounds` | `ExtChapterBounds` | — |
| `float` | `ExtFloat` | `bounds` |
| `octave` | `ExtOctave` | `bounds` |
| `decimal-glyphs` | `ExtAnimator` (alias side effect) | — |
| `order` | `ExtChapterOrder` | — |

`requires` is the only dependency mechanism. A pass declares what it needs to
have run before it, and nothing else. Order in the array is the execution order;
`requires` exists so a future scheduler, or a contributor reading the list, can
tell which passes are independent.

You can read this live from the running server at `/api/extensions`, which
returns each pass with its id, source and requirements.

---

## 4. How to add a feature: the loop

Worked example: add a pass that annotates each row with something new.

1. **Decide the layer.** If it changes what a digit *means*, it is decode and
   needs the author's sign-off. If it annotates, derives, formats, groups or
   sorts an already-decoded result, it is an extension.
2. **Write the Python pass first.** Add a class to `extensions.py` beside the
   existing ones, following their shape: take the data, compute what you need
   from scratch, return the data with your field added. Recompute freely; do not
   reach into another pass's output for convenience.
3. **Register it in the pipeline** inside `ApplyExtensions`, in the position the
   pass needs, with its dependencies declared.
4. **Mirror it in JavaScript.** Add `applyYourThing(data)` to
   `LaeGOS-Skydrive/DataCore/src/extensions.js`, then append an entry to
   `extensionPipeline`:
   `{ id, source: "ExtYourThing", description, requires: [...], apply: applyYourThing }`.
   Keep the id, source name and `requires` identical to the Python side. The id
   is the contract; tests and `/api/extensions` use it.
5. **Add tests before regenerating anything.** One case in
   `test/compatibility.test.js` and one in `test_canonical_python.py`, asserting
   the new field against the canonical data. If the field cannot be checked
   against canonical data, assert the invariant it must preserve instead.
6. **Run `npm test`.** Both suites must pass. A failure here is information, not
   an obstacle: it tells you whether your pass changed decode output.
7. **Only then touch a canonical file**, and only if the feature genuinely
   changes the specification. A new field on every row *is* a specification
   change; then update `complete.json` in its own commit, explain why in the
   message, and update `NumberDatabase.md` in the same commit. Never regenerate
   canonical JSON to silence a failing assertion.
8. **Document it** in `ExtensionsReference.md` (and `DecoderReference.md` if you
   touched decode), then sync.

---

## 5. Rules that keep this project stable

These are the ones that matter most when an AI is editing:

- **Never edit `decoder.py` to make an extension easier.** Recompute instead.
- **Never regenerate a canonical JSON file to make a test pass.** A test failure
  is a disagreement about the specification; resolve the disagreement.
- **Keep the two languages in step.** A pass that exists in Python but not in
  `extensionPipeline` (or the reverse) is a bug, even if every test is green.
- **Do not reorder passes** without checking `requires` on every entry, and
  without running both suites.
- **Additive only.** New fields on existing rows are safe. Renaming or removing a
  field that `complete.json`, the docs or the tests rely on is a breaking change.
- **Idempotence where possible.** A pass should produce the same result whether it
  runs once or twice over the same data.
- **One concern per commit**, so a bad pass can be reverted without taking the
  rest with it.
- **Do not reformat untouched code.** Diffs are how the author reviews changes;
  a wholesale reformat hides the real edit.

---

## 6. Checking your work

| Question | How to answer it |
| --- | --- |
| Do the generators still reproduce the canonical files? | `npm test` at the repository root, or `GET /api/verify` on a running server. |
| Is my pass registered on both sides? | `GET /api/extensions`; compare with the class list in `extensions.py`. |
| Does the API serve my new database? | Add it to `DATABASE_FILES` in `databases.js`, then `GET /api/databases`. |
| What does a given digit string decode to? | `GET /api/decode?digits=112&R=2`. |
| What is the full number space for a radius? | `GET /api/number-space?R=1&base=4`. |
| Which docs exist? | `GET /api/docs`. |

Start the server with `cd LaeGOS-Skydrive/DataServer && npm start` (default port
3000), or `npm start` from the repository root.

---

## 7. Orientation for a fresh agent

1. `GettingStarted.md` — the three audience paths; pick "implement".
2. `NumberSpace.md` — what a number is here, and what radius means.
3. `DecoderReference.md` — the frozen layer, function by function.
4. `ExtensionsReference.md` — the layer you are expected to extend.
5. `NumberDatabase.md` — the canonical files, field by field.
6. `Contributing.md` — workflow, review and commit conventions.
7. This page — the structural rule and the loop.

If a task asks you to change number semantics, stop and ask the author first: the
decoder and the canonical JSON are the shared contract that every other
implementation is tested against.
