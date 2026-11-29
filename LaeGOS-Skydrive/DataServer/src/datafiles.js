/**
 * DataServer / src/datafiles.js
 * ---------------------------------------------------------------------------
 * Inventory of every JSON file in the repository, split into:
 *   - canonical number databases  (LaeGOS-Skydrive/Examples/)
 *   - colour-coding datasets      (LaeGOS-Skydrive/ColorCoding/)
 *   - "rfx" reference datasets    (LaeGOS-Skydrive/DataRfx/)
 *   - manifests and other JSON    (package.json and friends)
 *
 * Two jobs:
 *   1. Answer "what JSON data exists in this repository, and is it valid?"
 *      so a contributor or an AI agent does not have to guess.
 *   2. Make that answer testable: `validate()` returns the files it could not
 *      parse, with a reason, instead of throwing on the first bad file.
 *
 * Nothing here writes to disk.
 */

import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { REPO_ROOT } from "./databases.js";

/** Directories never scanned for data files. */
export const IGNORED_DIRS = new Set([
  "node_modules",
  ".git",
  ".github",
  "dist",
  "build",
  "coverage",
  ".next",
  ".venv",
  "__pycache__",
]);

/** JSON that is project configuration, not project data. */
export const NON_DATA_JSON = new Set([
  "package.json",
  "package-lock.json",
  "tsconfig.json",
  ".eslintrc.json",
  "jsconfig.json",
]);

/**
 * Files intentionally kept in a relaxed (non-strict) format.
 * The value is the reason, shown to readers and to the tests.
 */
export const RELAXED_JSON = {
  "LaeGOS-Skydrive/DataRfx/draft.json":
    "Begins with a `/ ... /` header comment written by the author, so a strict JSON parser rejects it. " +
    "The body below the comment is ordinary JSON. Kept as-is because it is the author's own draft file.",
};

/**
 * The reference datasets served by the API, by short name.
 * `dir` is relative to the repository root.
 */
export const DATASET_FILES = {
  colors: { dir: "LaeGOS-Skydrive/ColorCoding", file: "colors.json", kind: "color-coding" },
  shapes: { dir: "LaeGOS-Skydrive/ColorCoding", file: "shapes.json", kind: "color-coding" },
  laegna: { dir: "LaeGOS-Skydrive/DataRfx", file: "laegna.json", kind: "rfx" },
  lacustics: { dir: "LaeGOS-Skydrive/DataRfx", file: "lacustics.json", kind: "rfx" },
  laebuddhism: { dir: "LaeGOS-Skydrive/DataRfx", file: "laebuddhism.json", kind: "rfx" },
  physecs: { dir: "LaeGOS-Skydrive/DataRfx", file: "physecs.json", kind: "rfx" },
  "rfx-draft": {
    dir: "LaeGOS-Skydrive/DataRfx",
    file: "draft.json",
    kind: "rfx",
    relaxed: true,
  },
};

const cache = new Map();

/**
 * Walk the repository and return every `.json` path, relative to the root.
 * @param {string} [root]
 * @returns {Promise<string[]>} sorted relative paths
 */
export async function walkJsonFiles(root = REPO_ROOT) {
  const found = [];

  async function visit(dir) {
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (IGNORED_DIRS.has(entry.name)) continue;
        await visit(path.join(dir, entry.name));
      } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".json")) {
        found.push(path.relative(root, path.join(dir, entry.name)).split(path.sep).join("/"));
      }
    }
  }

  await visit(root);
  return found.sort();
}

/** Which family a data file belongs to, from its path. */
export function classify(relativePath) {
  if (relativePath.startsWith("LaeGOS-Skydrive/Examples/")) return "canonical";
  if (relativePath.startsWith("LaeGOS-Skydrive/ColorCoding/")) return "color-coding";
  if (relativePath.startsWith("LaeGOS-Skydrive/DataRfx/")) return "rfx";
  if (NON_DATA_JSON.has(path.basename(relativePath))) return "manifest";
  return "other";
}

/**
 * Parse one file. Returns `{ok, value}` or `{ok:false, reason}` — never throws.
 * @param {string} relativePath
 */
export async function parseFile(relativePath) {
  const absolute = path.join(REPO_ROOT, relativePath);
  const raw = await readFile(absolute, "utf8");
  try {
    return { ok: true, value: JSON.parse(raw), bytes: Buffer.byteLength(raw) };
  } catch (error) {
    return {
      ok: false,
      reason: error instanceof Error ? error.message : String(error),
      bytes: Buffer.byteLength(raw),
    };
  }
}

/** Cached load of a named reference dataset (strict JSON only). */
export async function loadDataset(name) {
  const entry = DATASET_FILES[name];
  if (!entry) {
    throw new Error(
      `Unknown dataset "${name}". Known: ${Object.keys(DATASET_FILES).join(", ")}`,
    );
  }
  if (entry.relaxed) {
    throw new Error(
      `Dataset "${name}" is stored in a relaxed format and is not loaded through the API; see ${entry.file}.`,
    );
  }
  const key = `${entry.dir}/${entry.file}`;
  if (cache.has(key)) return cache.get(key);
  const parsed = await parseFile(key);
  if (!parsed.ok) throw new Error(`${key} is not valid JSON: ${parsed.reason}`);
  cache.set(key, parsed.value);
  return parsed.value;
}

/** List the reference datasets, with their paths, for the API index. */
export function listDatasets() {
  return Object.entries(DATASET_FILES).map(([name, entry]) => ({
    name,
    path: `${entry.dir}/${entry.file}`,
    kind: entry.kind,
    relaxed: Boolean(entry.relaxed),
  }));
}

/**
 * The whole inventory, plus every file that does not parse.
 * A relaxed file is reported in `relaxed`, not in `invalid`.
 */
export async function validate() {
  const paths = await walkJsonFiles();
  const files = [];
  const invalid = [];
  const relaxed = [];

  for (const relativePath of paths) {
    const kind = classify(relativePath);
    const parsed = await parseFile(relativePath);
    const note = RELAXED_JSON[relativePath];

    files.push({
      path: relativePath,
      kind,
      bytes: parsed.bytes,
      strict: parsed.ok,
      note: note ?? null,
    });

    if (parsed.ok) continue;
    const entry = { path: relativePath, kind, reason: parsed.reason };
    if (note) {
      relaxed.push({ ...entry, note });
    } else {
      invalid.push(entry);
    }
  }

  return {
    ok: invalid.length === 0,
    checked: files.length,
    files,
    invalid,
    relaxed,
    relaxedCount: relaxed.length,
    dataFiles: files.filter((file) => file.kind !== "manifest"),
    byKind: files.reduce((totals, file) => {
      totals[file.kind] = (totals[file.kind] ?? 0) + 1;
      return totals;
    }, {}),
  };
}
