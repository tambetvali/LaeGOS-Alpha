/**
 * DataServer / src/compatibility.js
 * ---------------------------------------------------------------------------
 * The heart of DataServer: regenerate the canonical databases from DataCore
 * and compare them, field by field, with the JSON files that the canonical
 * Python scripts (decoder.py, extensions.py) produced and that are checked
 * into `LaeGOS-Skydrive/Examples/`.
 *
 * If these checks pass, then:
 *   - the JavaScript port is database-compatible with the canonical scripts,
 *   - the canonical JSON files are internally consistent and reproducible,
 *   - any third-party implementation has a precise, executable specification.
 *
 * This module is used by the unit tests (test/compatibility.test.js) and by
 * the live `/api/verify` endpoint, so the same rules run in both places.
 */

import { buildDatabase, applyExtensions, mergeDatabases, DATACORE_VERSION } from "../../DataCore/src/index.js";
import { loadDatabase } from "./databases.js";

/**
 * Structural deep comparison that records readable paths for every mismatch.
 *
 * @param {any} actual value produced by DataCore
 * @param {any} expected value read from the canonical JSON file
 * @param {string} [where] path prefix for messages
 * @param {string[]} [out] collected differences
 * @param {number} [limit] stop after this many differences
 * @returns {string[]}
 */
export function deepDiff(actual, expected, where = "", out = [], limit = 25) {
  if (out.length >= limit) return out;

  if (actual === expected) return out;

  const actualType = Array.isArray(actual) ? "array" : actual === null ? "null" : typeof actual;
  const expectedType = Array.isArray(expected) ? "array" : expected === null ? "null" : typeof expected;

  if (actualType !== expectedType) {
    out.push(`${where || "<root>"}: type ${actualType} !== ${expectedType} (${short(actual)} vs ${short(expected)})`);
    return out;
  }

  if (actualType === "array") {
    if (actual.length !== expected.length) {
      out.push(`${where}: length ${actual.length} !== ${expected.length}`);
    }
    const n = Math.min(actual.length, expected.length);
    for (let i = 0; i < n && out.length < limit; i += 1) {
      deepDiff(actual[i], expected[i], `${where}[${i}]`, out, limit);
    }
    return out;
  }

  if (actualType === "object") {
    const keys = new Set([...Object.keys(actual), ...Object.keys(expected)]);
    for (const key of keys) {
      if (out.length >= limit) break;
      const path = where ? `${where}.${key}` : key;
      if (!(key in actual)) {
        out.push(`${path}: missing in generated output (canonical has ${short(expected[key])})`);
      } else if (!(key in expected)) {
        out.push(`${path}: unexpected in generated output (${short(actual[key])})`);
      } else {
        deepDiff(actual[key], expected[key], path, out, limit);
      }
    }
    return out;
  }

  out.push(`${where || "<root>"}: ${short(actual)} !== ${short(expected)}`);
  return out;
}

/**
 * Compact JSON preview for diff messages.
 * @param {any} value
 * @returns {string}
 */
function short(value) {
  const text = JSON.stringify(value);
  if (text === undefined) return String(value);
  return text.length > 120 ? `${text.slice(0, 117)}...` : text;
}

/**
 * Regenerate the canonical `numbers.json` (base 4, radii 1..4).
 * @returns {{meta: object, chapters: Array<object>}}
 */
export function regenerateNumbers() {
  return buildDatabase([1, 2, 3, 4], 4);
}

/**
 * Regenerate the canonical tiny binary database `numbers.bin.json`.
 * @returns {{meta: object, chapters: Array<object>}}
 */
export function regenerateBin() {
  return buildDatabase([0.5], 2, {
    description: "Laegna / Waveweaver tiny number system",
    special: "binary",
  });
}

/**
 * Regenerate the canonical extended database `complete.json` by merging the
 * tiny binary database and the base-4 database, then running every extension
 * pass exactly as extensions.py does.
 * @returns {{meta: object, chapters: Array<object>}}
 */
export function regenerateComplete() {
  const bin = regenerateBin();
  const numbers = regenerateNumbers();
  const merged = mergeDatabases([bin, numbers], {
    version: 1,
    description: "Laegna / Waveweaver complete number system",
  });
  return applyExtensions(merged);
}

/**
 * One named compatibility check.
 * @typedef {{id: string, description: string, source: string, ok: boolean, differences: string[], chapters: number, rows: number}} CheckResult
 */

/**
 * Compare a generated database against a canonical file.
 *
 * @param {string} id short check id
 * @param {string} database canonical database short name
 * @param {{meta: object, chapters: Array<object>}} generated
 * @param {string} description
 * @returns {Promise<CheckResult>}
 */
async function compareWithCanonical(id, database, generated, description) {
  const canonical = await loadDatabase(database);
  const differences = deepDiff(generated, canonical);
  const chapters = Array.isArray(canonical.chapters) ? canonical.chapters.length : 0;
  const rows = (canonical.chapters || []).reduce(
    (sum, chapter) => sum + (Array.isArray(chapter.numbers) ? chapter.numbers.length : 0),
    0
  );
  return {
    id,
    description,
    source: `Examples/${database}`,
    ok: differences.length === 0,
    differences,
    chapters,
    rows,
  };
}

/**
 * Run every canonical compatibility check.
 * @returns {Promise<{ok: boolean, version: string, checks: CheckResult[], checkedAt: string}>}
 */
export async function runAllChecks() {
  const checks = [];

  checks.push(
    await compareWithCanonical(
      "numbers.json",
      "numbers",
      regenerateNumbers(),
      "Base-4 Laegna number space, radii 1..4, decoded by DataCore"
    )
  );

  checks.push(
    await compareWithCanonical(
      "numbers.bin.json",
      "bin",
      regenerateBin(),
      "Tiny binary Laegna space (R = 0.5, base 2)"
    )
  );

  checks.push(
    await compareWithCanonical(
      "complete.json",
      "complete",
      regenerateComplete(),
      "Merged database with Bounds, Float, Octave and glyph extensions applied"
    )
  );

  return {
    ok: checks.every((check) => check.ok),
    version: DATACORE_VERSION,
    checks,
    checkedAt: new Date().toISOString(),
  };
}

/**
 * Count rows in a database object.
 * @param {any} data
 * @returns {number}
 */
export function countRows(data) {
  if (!data || !Array.isArray(data.chapters)) return 0;
  return data.chapters.reduce(
    (sum, chapter) => sum + (Array.isArray(chapter.numbers) ? chapter.numbers.length : 0),
    0
  );
}
