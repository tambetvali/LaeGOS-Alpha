# DataServer

Zero-dependency Node server for the canonical Laegna / Waveweaver number
databases. It does three things:

1. **Serves the canonical JSON** in `../Examples/` as a read-only API.
2. **Regenerates and diffs** those files on demand, so you can see whether the
   implementations still agree with the data.
3. **Serves the static LaeGOS-Alpha site** and the documentation pages, so one
   process hosts both the site and its data.

There is no `npm install` step: only Node built-ins are used.

```bash
cd LaeGOS-Skydrive/DataServer
npm start          # http://localhost:3000  (PORT defaults to 3000)
```

## Why it exists

The number databases are canonical: `decoder.py` and `extensions.py` must
reproduce them exactly. DataServer is where that claim is *checked*, both by the
test suites and by a live endpoint, and where the data becomes explorable.

## Scripts

| Command | What it does |
| --- | --- |
| `npm start` | Start the server (`node server.js`). |
| `npm test` | `node --test test/` — the JavaScript compatibility suite. |
| `npm run test:python` | `pytest test/python -q` — the Python compatibility suite. |
| `npm run test:all` | Both suites. |

Expected result on a healthy checkout: **22 JavaScript checks** and
**20 Python checks**, all passing.

## Test suites

### `test/compatibility.test.js` (JavaScript)

Asserts that `DataCore` regenerates the canonical databases exactly:

* `numbers.json` — all four chapters, row for row;
* `numbers.bin.json` — the tiny binary chapter, including its minimal row shape;
* `complete.json` — the extended database;
* decoder primitives: `num2let`, `num2hex`, hex labels, positional values, and
  the fractional radius `R = 0.5` with `base = 2`;
* extension pipeline order and the canonical-preservation rule;
* database loading and metadata for `lanes.json` and `octaves.json`.

### `test/python/test_canonical_python.py` (Python)

Imports the hand-written `../Examples/decoder.py` and `../Examples/extensions.py`,
runs them **in a temporary copy** of `Examples/`, and asserts the produced files
are byte-identical to the canonical ones. The canonical files are never touched
by a test run.

This is the suite that answers the project's original question: the scripts were
written when only "these are base-4 numbers" was known, so they are tested against
the complete databases.

## API

All responses are JSON. Errors return `{"error": "..."}` with a 4xx/5xx status.

| Endpoint | Returns |
| --- | --- |
| `GET /api` | Index of endpoints. |
| `GET /api/health` | Liveness plus the DataCore version. |
| `GET /api/databases` | `{"databases": [...], "examples": [...]}` — one summary per canonical database (bytes, `meta`, chapters, row counts) plus the list of every JSON file in `Examples/`. |
| `GET /api/database/:name` | One whole database (`numbers`, `bin`, `complete`, `lanes`, `octaves`, `animation`). |
| `GET /api/database/:name/chapter?R=2` | One chapter of a database, selected by radius: `{R, base, special, numbers}`. |
| `GET /api/number-space` | The space itself: radii, bases, sizes. |
| `GET /api/decode?digits=1,0&R=2` | Decode a digit list into its glyphs and columns. |
| `GET /api/verify` | Regenerates the databases and reports diffs against the canonical files. |
| `GET /api/extensions` | The extension pipeline passes, in order, with their requirements. |
| `GET /api/docs` | Documentation pages that exist. |
| `GET /api/doc/:name` | The raw Markdown of one documentation page. |
| `GET /api/data-files` | Every JSON file in the repository with its kind, size and parse status. `ok` is `true` when every strict file parses; `relaxed` lists the documented exceptions. |
| `GET /api/dataset` | The reference datasets — colour coding and `DataRfx` — with `name`, `kind`, `path` and a `relaxed` flag. |
| `GET /api/dataset/:name` | One dataset's parsed JSON. `rfx-draft` is refused with a readable reason because it is not strict JSON. |

Anything that is not `/api/...` is served as a static file from the repository
root, so the existing site (and its `index.html`) keeps working.

### Response shapes

Two endpoints return a wrapped object rather than a bare array, because they
carry a companion list alongside the payload:

```jsonc
// GET /api/databases
{ "databases": [ { "name": "numbers", "file": "numbers.json", "chapters": [...] } ],
  "examples":  [ "animation.json", "complete.json", "numbers.bin.json" ] }

// GET /api/database  (no name given)
{ "databases": [ "numbers", "bin", "complete", "lanes", "octaves", "animation" ] }
```

So the first database name is at `databases[0].name`, and the chapter radius is
at the top level of a chapter response (`R`, `base`). Everything else returns the
database or chapter object directly.

### Examples

```bash
curl -s localhost:3000/api/health | jq
curl -s localhost:3000/api/databases | jq '.[] | {name, totalRows}'
curl -s "localhost:3000/api/database/bin/chapter?R=0.5" | jq '.numbers | length'   # 6
curl -s localhost:3000/api/verify | jq
curl -s localhost:3000/api/docs | jq '.[] | select(.exists) | .name'
curl -s localhost:3000/api/data-files | jq '{ok, checked, byKind}'
```

`/api/verify` is the quickest manual check: it regenerates in memory and tells you
whether the shipped files are reproducible, without writing anything.

## Layout

```
DataServer/
  server.js              HTTP server: API routing + static files
  src/databases.js       DATABASE_FILES, DOC_FILES, loaders, summaries
  src/compatibility.js   regeneration + deepDiff + runAllChecks
  test/compatibility.test.js       JavaScript suite
  test/python/test_canonical_python.py  Python suite
```

`src/databases.js` is the single place to register a new database file or a new
documentation page; the API lists whatever is registered there.

## Design notes

* **Read-only.** The server never writes to `Examples/`. Regeneration happens in
  memory, so exploring data cannot corrupt the canonical files.
* **No dependencies.** A repository meant to be studied should not require an
  install step to be run or tested.
* **Documentation is served, not duplicated.** `/api/doc/:name` reads the same
  Markdown files that GitHub renders, so the two never drift apart.

## Documentation

* [../DataCore/README.md](../DataCore/README.md) — documentation index.
* [../DataCore/NumberDatabase.md](../DataCore/NumberDatabase.md) — the canonical files.
* [../DataCore/Contributing.md](../DataCore/Contributing.md) — how to add data and tests.
* [../DataCore/Roadmap.md](../DataCore/Roadmap.md) — planned work.
