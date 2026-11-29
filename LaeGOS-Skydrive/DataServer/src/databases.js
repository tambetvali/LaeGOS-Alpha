/**
 * DataServer / src/databases.js
 * ---------------------------------------------------------------------------
 * Locates and loads the canonical JSON number databases that ship with the
 * repository (in `LaeGOS-Skydrive/Examples/`) and the documentation files that
 * describe them.
 *
 * Nothing here writes to disk: the canonical files are the source of truth and
 * DataServer only reads them.
 */

import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

/** .../LaeGOS-Skydrive/DataServer */
export const DATASERVER_DIR = path.resolve(here, "..");
/** .../LaeGOS-Skydrive */
export const SKYDRIVE_DIR = path.resolve(DATASERVER_DIR, "..");
/** repository root */
export const REPO_ROOT = path.resolve(SKYDRIVE_DIR, "..");
/** .../LaeGOS-Skydrive/Examples — where the canonical databases live */
export const EXAMPLES_DIR = path.join(SKYDRIVE_DIR, "Examples");

/**
 * Canonical databases, by short name.
 * `numbers` and `bin` are produced by decoder.py, `complete` by extensions.py.
 */
export const DATABASE_FILES = {
  numbers: "numbers.json",
  bin: "numbers.bin.json",
  complete: "complete.json",
  lanes: "lanes.json",
  octaves: "octaves.json",
  animation: "animation.json",
};

/** Documentation that explains the databases and the implementations. */
export const DOC_FILES = {
  "data-core": "LaeGOS-Skydrive/DataCore/README.md",
  "discrete-numbers": "LaeGOS-Skydrive/DataCore/DiscreteNumbers.md",
  "number-space": "LaeGOS-Skydrive/DataCore/NumberSpace.md",
  "number-database": "LaeGOS-Skydrive/DataCore/NumberDatabase.md",
  "lanes": "LaeGOS-Skydrive/DataCore/Lanes.md",
  "lane-database": "LaeGOS-Skydrive/DataCore/LaneDatabase.md",
  "decoder": "LaeGOS-Skydrive/DataCore/DecoderReference.md",
  "extensions": "LaeGOS-Skydrive/DataCore/ExtensionsReference.md",
  "contributing": "LaeGOS-Skydrive/DataCore/Contributing.md",
  "getting-started": "LaeGOS-Skydrive/DataCore/GettingStarted.md",
  "operators": "LaeGOS-Skydrive/DataCore/Operators.md",
  "data-files": "LaeGOS-Skydrive/DataCore/DataFiles.md",
  "ai-extension": "LaeGOS-Skydrive/DataCore/AIExtensionGuide.md",
  "roadmap": "LaeGOS-Skydrive/DataCore/Roadmap.md",
};

const cache = new Map();

/**
 * Read and parse a JSON file, memoised.
 * @param {string} filePath absolute path
 * @returns {Promise<any>}
 */
export async function readJson(filePath) {
  const key = `json:${filePath}`;
  if (cache.has(key)) return cache.get(key);
  const text = await readFile(filePath, "utf8");
  const value = JSON.parse(text);
  cache.set(key, value);
  return value;
}

/**
 * Load a canonical database by short name.
 * @param {keyof DATABASE_FILES} name
 * @returns {Promise<any>}
 */
export async function loadDatabase(name) {
  const file = DATABASE_FILES[name];
  if (!file) {
    const error = new Error(
      `Unknown database "${name}". Known: ${Object.keys(DATABASE_FILES).join(", ")}`
    );
    error.statusCode = 404;
    throw error;
  }
  return readJson(path.join(EXAMPLES_DIR, file));
}

/**
 * Read a documentation file by short name.
 * @param {keyof DOC_FILES} name
 * @returns {Promise<string>}
 */
export async function loadDoc(name) {
  const file = DOC_FILES[name];
  if (!file) {
    const error = new Error(`Unknown document "${name}". Known: ${Object.keys(DOC_FILES).join(", ")}`);
    error.statusCode = 404;
    throw error;
  }
  const key = `doc:${file}`;
  if (cache.has(key)) return cache.get(key);
  const text = await readFile(path.join(REPO_ROOT, file), "utf8");
  cache.set(key, text);
  return text;
}

/**
 * Summarise every canonical database on disk.
 * @returns {Promise<Array<object>>}
 */
export async function listDatabases() {
  const out = [];
  for (const [name, file] of Object.entries(DATABASE_FILES)) {
    const filePath = path.join(EXAMPLES_DIR, file);
    try {
      const info = await stat(filePath);
      const data = await readJson(filePath);
      const chapters = Array.isArray(data.chapters) ? data.chapters : [];
      out.push({
        name,
        file,
        bytes: info.size,
        modified: info.mtime.toISOString(),
        meta: data.meta ?? null,
        chapters: chapters.map((chapter) => ({
          R: chapter.R,
          base: chapter.base,
          special: chapter.special ?? null,
          rows: Array.isArray(chapter.numbers) ? chapter.numbers.length : 0,
          bounds: chapter.Bounds ?? null,
        })),
        totalRows: chapters.reduce(
          (sum, chapter) => sum + (Array.isArray(chapter.numbers) ? chapter.numbers.length : 0),
          0
        ),
      });
    } catch (error) {
      out.push({ name, file, error: error.message });
    }
  }
  return out;
}

/**
 * List the documentation files that actually exist.
 * @returns {Promise<Array<{name: string, file: string, exists: boolean}>>}
 */
export async function listDocs() {
  const out = [];
  for (const [name, file] of Object.entries(DOC_FILES)) {
    let exists = false;
    try {
      await stat(path.join(REPO_ROOT, file));
      exists = true;
    } catch {
      exists = false;
    }
    out.push({ name, file, exists });
  }
  return out;
}

/**
 * List every JSON file in Examples/, including ones not in DATABASE_FILES.
 * @returns {Promise<string[]>}
 */
export async function listExampleFiles() {
  const entries = await readdir(EXAMPLES_DIR, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
    .map((entry) => entry.name)
    .sort();
}
