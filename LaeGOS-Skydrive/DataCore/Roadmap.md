# Roadmap and development plan

This is a working plan, not a promise list. Each item states what is done, what is
next, and what would count as finished.

## Done

| Area | State |
| --- | --- |
| Canonical data identified | Six JSON files in `Examples/` are canonical: `numbers.json`, `numbers.bin.json`, `complete.json`, `lanes.json`, `octaves.json`, `animation.json`. |
| Python implementations tested | `decoder.py` and `extensions.py` reproduce every canonical file byte for byte (`pytest test/python`, 22 checks). |
| JavaScript port | `DataCore` regenerates the three number databases exactly (`npm test`, 37 checks). |
| Fractional radius | `R = 0.5` / `base = 2` handled; digit length is `max(1, round(R))`. |
| Tiny database documented | `numbers.bin.json` documented row by row. |
| Lane database documented | `lanes.json` documented field by field, including the `SC5N` format tag. |
| DataServer | Zero-dependency Node HTTP API + number explorer over the canonical files. |
| Contributor docs | `Contributing.md`, `NumberSpace.md`, `NumberDatabase.md`, `DecoderReference.md`, `ExtensionsReference.md`, `Lanes.md`, `LaneDatabase.md`. |
| Every JSON file documented | `DataFiles.md` covers the colour-coding and `DataRfx` datasets as well as the canonical databases; `datafiles.js` and `GET /api/data-files` check them, and `/api/dataset/:name` serves them. |
| AI extension guide | `AIExtensionGuide.md` states the one structural rule (frozen decoder, additive extensions) and the loop for adding a feature, for AI agents and humans alike. |
| Documentation is tested | `test/docs.test.js` verifies every served document exists and every relative documentation and navigation link resolves. |
| Cross-implementation fuzzing | `test/fuzz.test.js` compares `decoder.py` with the JavaScript port on 540 deterministic digit strings — every base-4 string of length 1–4 plus 200 seeded random strings of length 5–12 — for both value functions, the waveweaver digits and `num2let`. |
| Navigation pages | `index.html` in the root, `LaeGOS-Skydrive/`, `DataCore/`, `DataServer/` and `Examples/`, each able to build its GitHub, AppJet and Neocities address. |

## Next

### 1. Number explorer UI

A small browser page that walks the databases: pick a chapter, see the rows, see
the glyph, hex and binary columns, and see the lane coordinates for the same
glyph.

*Acceptance:* opening `/` lists every database; selecting a chapter shows its rows;
selecting a row shows its lane coordinates.

### 2. Cross-implementation fuzzing — done

`DataServer/test/fuzz.test.js` compares `decoder.py` with the JavaScript port on 540
deterministic digit strings: every base-4 string of length 1–4, plus 200 seeded random
strings of length 5–12. It checks `LaegnaValueBase4`, `WaveweaverValueBase4`,
`WaveweaverDigitsBase4` and `num2let`, and additionally asserts the value functions are
stable under re-entry (no shared mutable state between calls).

*Acceptance:* met — zero diffs across the whole set. The generator is a seeded LCG rather
than `Math.random`, so any future failure reproduces exactly from the printed digit string.

Still open under this heading: fuzzing whole *chapters* — generated radii, bases and
extension passes compared file against file — instead of only the value functions.

### 3. Lane database expansion

Bring the larger upstream lane database (from LaeLane / LaeGOS) into the same
documented shape, keeping `format[0] === "SC5N"`.

*Acceptance:* the larger file loads, its extra radii are listed, and a consumer
written against the local copy works unchanged.

### 4. Number-type registry

`LaeGOS-Skydrive/DataLib/number-types.js` already sketches number types
(`NumberType`, `BinaryDriverType`, `WaveNumberType`). Wire it to `DataCore` so a
number type is a first-class, testable object.

*Acceptance:* each registered type can render and parse a row, and the registry is
covered by tests.

### 5. Documentation site

Serve the `DataCore/*.md` pages through `DataServer` so the same content is
readable on GitHub and in the browser deployment.

*Acceptance:* every documented page has a URL, and the index links them.

## Open questions

| Question | Why it matters |
| --- | --- |
| Is the fixed `-8` negative frame intentional? | It is reproduced faithfully, but a reader may expect `-half … -1`. Answering it decides whether future data keeps the frame. |
| Should `SrcAxeY` strings be real JSON pointers? | They currently say `Axes.` while the root key is `axes`. Making them pointers would let tools resolve provenance mechanically. |
| Should the tiny chapter label negatives `-1` or follow the `-8` frame? | The tiny chapter uses `-1`; the base-4 chapters use the frame. A single rule would simplify consumers. |
| Do lanes need a revision bump? | Only if the record shape changes; adding radii does not require it. |

## Non-goals

* Replacing the canonical JSON with a database. The files are the deliverable.
* Rewriting the Python scripts in a different style. Their names and structure are
  part of the contract.
* Changing the number space itself. This project documents and verifies it.

## How to pick up work

1. Read [Contributing.md](Contributing.md).
2. Run `npm run test:all` in `LaeGOS-Skydrive/DataServer` and confirm both suites
   are green before you change anything.
3. Take one item from **Next**, and add its acceptance check to the suites as you
   implement it.
