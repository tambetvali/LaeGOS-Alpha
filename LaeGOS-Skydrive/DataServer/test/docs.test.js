/**
 * DataServer / test / docs.test.js
 * ---------------------------------------------------------------------------
 * Documentation is part of the product here: human readers and AI agents both
 * navigate it by link, and a broken link is a dead end for either of them.
 *
 * These tests keep the documentation as verifiable as the number databases:
 *
 *   1. every document that `/api/doc/:name` claims to serve really exists;
 *   2. every relative Markdown link in `DataCore/*.md` and the root README
 *      resolves to a file on disk;
 *   3. every local `href` in the navigation pages (`index.html`) resolves too,
 *      with `/...` treated as the server root, exactly as the server serves it.
 *
 * They read files only; nothing is generated or written.
 */

import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { DOC_FILES } from "../src/databases.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SERVER_DIR = path.resolve(HERE, "..");
const REPO_ROOT = path.resolve(SERVER_DIR, "..", "..");
const DATA_CORE = path.join(REPO_ROOT, "LaeGOS-Skydrive", "DataCore");
const SKYDRIVE = path.join(REPO_ROOT, "LaeGOS-Skydrive");

const EXTERNAL = /^(https?:|mailto:|data:|tel:|javascript:|\/\/|#)/i;

async function exists(target) {
  try {
    await stat(target);
    return true;
  } catch {
    return false;
  }
}

/** Resolve a link the way the server would: `/x` is relative to the repo root. */
function resolveTarget(file, target) {
  if (target.startsWith("/")) return path.join(REPO_ROOT, target);
  return path.resolve(path.dirname(file), target);
}

test("every document listed in DOC_FILES exists on disk", async () => {
  const names = Object.keys(DOC_FILES);
  assert.ok(names.length >= 12, `expected the full document set, saw ${names.length}`);

  for (const [name, relative] of Object.entries(DOC_FILES)) {
    assert.ok(
      await exists(path.join(REPO_ROOT, relative)),
      `/api/doc/${name} points at a missing file: ${relative}`,
    );
  }

  // The documents this project added must stay served, not merely present.
  for (const name of ["data-files", "ai-extension", "getting-started", "operators"]) {
    assert.ok(name in DOC_FILES, `${name} is served through /api/doc`);
  }
});

test("relative Markdown links in the documentation resolve", async () => {
  const files = (await readdir(DATA_CORE))
    .filter((name) => name.endsWith(".md"))
    .map((name) => path.join(DATA_CORE, name));
  files.push(path.join(REPO_ROOT, "README.md"));

  const linkRe = /\[[^\]]*\]\(([^)\s]+)\)/g;
  const broken = [];
  let checked = 0;

  for (const file of files) {
    const text = await readFile(file, "utf8");
    for (const match of text.matchAll(linkRe)) {
      const target = match[1].split("#")[0].split("?")[0].trim();
      if (!target || EXTERNAL.test(target)) continue;
      checked += 1;
      if (!(await exists(resolveTarget(file, target)))) {
        broken.push(`${path.relative(REPO_ROOT, file).replaceAll("\\", "/")} → ${target}`);
      }
    }
  }

  assert.ok(checked >= 50, `expected a meaningful number of links, saw ${checked}`);
  assert.deepEqual(broken, [], "broken relative documentation links");
});

test("local href links in the navigation pages resolve", async () => {
  const pages = [path.join(REPO_ROOT, "index.html")];
  for (const entry of await readdir(SKYDRIVE, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const page = path.join(SKYDRIVE, entry.name, "index.html");
    if (await exists(page)) pages.push(page);
  }

  const hrefRe = /href="([^"]+)"/g;
  const broken = [];
  let checked = 0;

  for (const file of pages) {
    const text = await readFile(file, "utf8");
    for (const match of text.matchAll(hrefRe)) {
      const target = match[1].split("#")[0].split("?")[0].trim();
      if (!target || EXTERNAL.test(target)) continue;
      if (target.startsWith("/api")) continue; // server routes, not files
      checked += 1;
      if (!(await exists(resolveTarget(file, target)))) {
        broken.push(`${path.relative(REPO_ROOT, file).replaceAll("\\", "/")} → ${target}`);
      }
    }
  }

  assert.ok(checked >= 20, `expected a meaningful number of navigation links, saw ${checked}`);
  assert.deepEqual(broken, [], "broken navigation links");
});
