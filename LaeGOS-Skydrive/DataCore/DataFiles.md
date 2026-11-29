# Every JSON data file in this repository

`NumberDatabase.md` documents the *canonical number databases*. This page covers
**every other JSON file in the repository**: the colour-coding datasets, the
`DataRfx` reference sets, and the manifests — plus the code and tests that keep
them honest.

This page is written for two readers at once, because they are equal priorities
here: a human who wants to know what a file is for, and an AI agent that has to
read or extend one without guessing. Sections marked **For AI agents** are
deliberately literal; the rest is prose.

There are no Q&A-format JSON files in this repository at this time. If one is
added, it belongs in `LaeGOS-Skydrive/DataRfx/` (or a new `Data*` folder) and
must be registered in `DATASET_FILES` so the inventory and the tests cover it —
see [Adding a dataset](#adding-a-dataset).

---

## 1. The three families

| Family | Location | Status | Purpose |
| --- | --- | --- | --- |
| Canonical number databases | `LaeGOS-Skydrive/Examples/` | **Canonical** — checked against the generators | `numbers`, `bin`, `complete`, `lanes`, `octaves`, `animation` |
| Colour-coding datasets | `LaeGOS-Skydrive/ColorCoding/` | Reference data, hand-written | Symbols for colours, operators and shapes, with meanings |
| `DataRfx` reference sets | `LaeGOS-Skydrive/DataRfx/` | Reference data, hand-written, partly work in progress | Thematic tables: alphabet, logic, numbers, operators, physics, music, Buddhism |

Field-by-field detail for the first family is in
[NumberDatabase.md](./NumberDatabase.md); it is not repeated here.

---

## 2. Colour-coding datasets

`LaeGOS-Skydrive/ColorCoding/colors.json` (5,465 bytes) and
`LaeGOS-Skydrive/ColorCoding/shapes.json` (1,337 bytes) share one shape:

```json
{
  "title": "Color Coding",
  "sections": [
    {
      "title": "Four Primary Values",
      "groups": [
        {
          "title": "Operators",
          "items": [
            { "symbol": "💛", "alternatives": ["÷"], "meaning": "Division sign or operator" }
          ]
        }
      ]
    }
  ]
}
```

| Field | Type | Meaning |
| --- | --- | --- |
| `title` | string | Name of the dataset. |
| `sections[]` | array | Top-level grouping; each has a `title`. |
| `sections[].groups[]` | array | Sub-grouping inside a section; each has a `title`. |
| `sections[].groups[].items[]` | array | The actual entries. |
| `items[].symbol` | string | The glyph shown, usually an emoji or a mathematical sign. |
| `items[].alternatives` | array of strings | Other spellings of the same symbol. |
| `items[].meaning` | string | What the symbol denotes. |

The nesting is `title → sections → groups → items`, and every level carries its
own `title`. That is what the tests assert, because it is what a renderer needs.

**For AI agents:** these files are presentational. Do not derive number semantics
from `colors.json`; the semantics live in `decoder.py`, `extensions.py` and the
canonical databases. Reading `colors.json` is safe and side-effect free via
`loadDataset("colors")` or `GET /api/data-files`.

---

## 3. `DataRfx` reference sets

| File | Size | Top-level keys | What it holds |
| --- | --- | --- | --- |
| `laegna.json` | 85,803 B | 13 | Base alphabet, I Ching, logic variants, number systems, operators |
| `lacustics.json` | 20,251 B | 28 | Musical acoustics: notes, octave flow, matrices, orderings, rests |
| `laebuddhism.json` | 9,735 B | 11 | Base systems, body realms, chakras, paradigms, attitudes |
| `physecs.json` | 7,770 B | 5 | Physical alphabet, diagram, letters, relations |
| `draft.json` | 94,263 B | — | **Not strict JSON** — see below |

### 3.1 Section keys

`laegna.json`:

```
gen-laegnaBaseAlphabet-simplified, iching, laegnaBaseAlphabet, laegnaLogecs,
laegnaLogecs-manual, laegnaLogecs-u, laegnaLogecs-y, laegnaLogecs-yy,
laegnaLogecsLaegna2, laegnaLogecsLatin2, laegnaNumberSystems,
laegnaOperators, schema
```

`lacustics.json`:

```
laegna440, laegnaAcoustics, laegnaDurationScales, laegnaHexadecimalMusic,
laegnaHexadecimalMusicMap, laegnaMusicalCoordinates, laegnaMusicalDomains,
laegnaMusicalForms, laegnaMusicalMatrix, laegnaMusicalMatrixIOAEZXY,
laegnaMusicalMatrixLinearized, laegnaMusicalMatrixZXYIOAE, laegnaMusicalRelations,
laegnaNoteMap, laegnaNotes, laegnaNotes12, laegnaNotes12-orderings,
laegnaNotesComplete16-groups, laegnaNotesComplete16-order, laegnaNotesSub4,
laegnaNotesSub4-map, laegnaNotesSub4-orderings, laegnaNotesSub4-theory,
laegnaOctaveFlow, laegnaParadigms, laegnaRests, laegnaScoreSystems, schema
```

`laebuddhism.json`:

```
laegnaBaseSystems, laegnaBodyRealms, laegnaBuddhism, laegnaBuddhistVikingDaoist,
laegnaChakra16, laegnaMappings, laegnaParadigms7, laegnaProcessingAttitudes,
laegnaTheory, laegnaThinkingAttitudes, schema
```

`physecs.json`:

```
laegnaPhysicalAlphabet, laegnaPhysicalDiagram, laegnaPhysicalLetters,
laegnaPhysicalRelations, schema
```

### 3.2 The `schema` key

Every strict `DataRfx` file carries a `schema` object describing itself. In
`laegna.json` it is:

```json
{
  "version": "1.0",
  "description": "LaeChing symbols and Laegna number / digit / letter encoding systems.",
  "image": "https://github.com/tambetvali/LaegnaBaseAlphabet/blob/main/Graphics/DaisyElise.png",
  "url": "https://github.com/tambetvali/LaeChing/tree/main/Programming",
  "url-2": "https://github.com/tambetvali/LaGOS-Physics-Laegna/tree/main/Lagenesis"
}
```

It names the upstream repository the data came from, which is how you trace a
section back to its source. `url` and `url-2` are optional keys; the value is a
pointer, not something to fetch automatically.

### 3.3 Record shape inside a section — read one record first

The *value* of a section varies: a string, an array of strings, an array of
objects, or an object keyed by name. There is no single record schema across
`DataRfx`, and this page will not invent one. Before relying on field names,
inspect one record:

```bash
jq '.laegnaOperators | if type=="array" then .[0] else (to_entries[0]) end' \
  LaeGOS-Skydrive/DataRfx/laegna.json
```

**For AI agents:** treat each section as opaque unless you have just inspected
it. Assert on the section *key* (stable) rather than on inner field names
(unstable). The tests follow exactly that rule.

### 3.4 `draft.json` — the one file that is not strict JSON

`draft.json` begins with a line the author wrote:

```
/ this file is here because I could not commit but must end right now /
```

A strict parser therefore rejects the file at line 1, column 1. Everything below
that comment is ordinary JSON, and its `schema` describes LaeChing symbols and
Laegna number / digit / letter encoding systems.

This is recorded in `RELAXED_JSON` in `DataServer/src/datafiles.js`, so the
inventory reports it as **relaxed with a reason** rather than as a failure, and
the test suite accepts exactly one such file. It is not loaded by
`loadDataset()`; asking for `rfx-draft` throws with a message pointing here.

To make it strict later, either delete the comment line or rename the file to
`.jsonc`. Then remove its entry from `RELAXED_JSON` and from the relaxed-file
assertion in the tests.

---

## 4. Manifests

`package.json` at the repository root and in `LaeGOS-Skydrive/DataCore/` and
`LaeGOS-Skydrive/DataServer/` are project configuration. The inventory
classifies them as `manifest` and keeps them out of the data-file count.

---

## 5. Automated processing

`LaeGOS-Skydrive/DataServer/src/datafiles.js` is the single source of truth for
"what JSON exists here". It is dependency-free and read-only.

| Export | Returns |
| --- | --- |
| `walkJsonFiles()` | Every `*.json` path relative to the repository root, sorted, skipping `node_modules`, `.git`, `dist`, `build`, `coverage`, `.next`, `.venv`, `__pycache__`. |
| `classify(path)` | `canonical` \| `color-coding` \| `rfx` \| `manifest` \| `other`. |
| `parseFile(path)` | `{ok:true, value, bytes}` or `{ok:false, reason, bytes}` — never throws. |
| `loadDataset(name)` | Parsed dataset for `colors`, `shapes`, `laegna`, `lacustics`, `laebuddhism`, `physecs`. Cached. Throws a readable error for an unknown name or a relaxed file. |
| `listDatasets()` | `[{name, path, kind, relaxed}]` for the API index. |
| `validate()` | `{ok, checked, files, invalid, relaxed, relaxedCount, dataFiles, byKind}` — the whole inventory in one call. |

Constants: `IGNORED_DIRS`, `NON_DATA_JSON`, `RELAXED_JSON`, `DATASET_FILES`.

Exposed over HTTP by DataServer (read-only, like every route there):

```
GET /api/data-files
```

---

## 6. What the tests check

JavaScript — `LaeGOS-Skydrive/DataServer/test/compatibility.test.js`:

- every JSON file in the repository parses, except exactly one documented relaxed file;
- the six canonical databases appear in the inventory as `canonical`, and manifests are counted separately;
- `colors` and `shapes` keep the `title → sections → groups → items` shape with a `symbol` on every item;
- the section keys this page lists really exist in `laegna`, `physecs`, `lacustics` and `laebuddhism`;
- the relaxed dataset is refused with a readable reason, and an unknown name is refused;
- `listDatasets()` covers all seven datasets with a path under `ColorCoding` or `DataRfx`.

Python — `LaeGOS-Skydrive/DataServer/test/python/test_canonical_python.py`:

- every JSON file in the repository parses, with the same single exception;
- the six canonical databases parse.

Run both with `npm test` from the repository root, or `npm run test:js` /
`npm run test:py` separately.

---

## 7. Adding a dataset

1. Put the file in `LaeGOS-Skydrive/ColorCoding/` or `LaeGOS-Skydrive/DataRfx/`
   (or a new `Data*` folder next to them).
2. Make it strict JSON. If it cannot be strict yet, add an entry to
   `RELAXED_JSON` with the reason — and expect the relaxed-file test to need
   updating, since it asserts exactly one exception.
3. Register it in `DATASET_FILES` in `DataServer/src/datafiles.js` with
   `{dir, file, kind}`.
4. Add a test that asserts the section keys you rely on. Do not assert inner
   field names you have not inspected.
5. Document it here: add a row to the table in section 3 (or 2) and, if the
   shape is new, a short skeleton like the one in section 2.
6. Run `npm test`, then sync.

**For AI agents:** steps 2–4 are the whole contract. A dataset that is not in
`DATASET_FILES` is invisible to the API and untested; a dataset asserted only by
inner field names will break on the author's next edit.

---

## 8. Quick recipes

```bash
# what JSON exists, and does it parse?
node -e 'import("./LaeGOS-Skydrive/DataServer/src/datafiles.js").then(async m => {
  const r = await m.validate();
  console.log(r.checked, "files;", r.invalid.length, "invalid;", r.relaxedCount, "relaxed");
  console.log(r.invalid, r.relaxed.map(x => x.path));
})'

# the section names of a DataRfx file
jq -r 'keys[]' LaeGOS-Skydrive/DataRfx/physecs.json

# one record from a section, whatever its shape
jq '.laegnaPhysicalAlphabet' LaeGOS-Skydrive/DataRfx/physecs.json | head -30

# every item symbol in the colour-coding data
jq -r '.sections[].groups[].items[].symbol' LaeGOS-Skydrive/ColorCoding/colors.json
```

---

## 9. Known limitations

- Inner record shapes in `DataRfx` are not schema-validated; only section keys and
  JSON validity are. A section can change shape without failing a test.
- `draft.json` is not strict JSON, by the author's choice; it is documented, not
  repaired.
- The inventory reads files, so it is only as current as the working tree. It does
  not verify that a dataset agrees with any upstream repository.
- Nothing here replaces the canonical-database checks: those live in
  `NumberDatabase.md`, `compatibility.js` and the `/api/verify` endpoint.
