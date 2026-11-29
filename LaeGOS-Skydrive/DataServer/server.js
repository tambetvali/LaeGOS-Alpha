/**
 * DataServer — HTTP API and number explorer for the canonical Laegna /
 * Waveweaver JSON number databases.
 *
 * Design goals
 *   - Zero dependencies: plain Node http, so it runs anywhere and needs no
 *     install step (important for a repository meant to be easy to study).
 *   - Read-only: the canonical JSON files are the source of truth and are never
 *     modified by the server.
 *   - It also serves the existing static LaeGOS-Alpha site, so one process
 *     hosts both the documentation and the API.
 *
 * Run:  node server.js          (PORT defaults to 3000)
 */

import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";

import {
  REPO_ROOT,
  DATABASE_FILES,
  loadDatabase,
  listDatabases,
  listDocs,
  loadDoc,
  listExampleFiles,
} from "./src/databases.js";
import { runAllChecks, countRows } from "./src/compatibility.js";
import {
  validate as validateDataFiles,
  listDatasets,
  loadDataset,
} from "./src/datafiles.js";
import {
  numberList,
  Rib,
  LaegnaValueBase4,
  WaveweaverValueBase4,
  WaveweaverDigitsBase4,
  DIGIT_LETTERS,
  extensionPipeline,
  DATACORE_VERSION,
} from "../DataCore/src/index.js";

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "0.0.0.0";

/* ------------------------------------------------------------------ helpers */

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".htm": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".jfif": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

/**
 * Send a JSON response.
 * @param {http.ServerResponse} res
 * @param {number} status
 * @param {any} body
 */
function sendJson(res, status, body) {
  const text = JSON.stringify(body, null, 2);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(text),
    "cache-control": "no-store",
    "access-control-allow-origin": "*",
  });
  res.end(text);
}

/**
 * Send a plain-text response.
 * @param {http.ServerResponse} res
 * @param {number} status
 * @param {string} text
 * @param {string} [type]
 */
function sendText(res, status, text, type = "text/plain; charset=utf-8") {
  res.writeHead(status, {
    "content-type": type,
    "content-length": Buffer.byteLength(text),
    "cache-control": "no-store",
    "access-control-allow-origin": "*",
  });
  res.end(text);
}

/**
 * Serve a file from the repository, guarding against path traversal.
 * @param {http.ServerResponse} res
 * @param {string} urlPath
 * @returns {Promise<boolean>} whether something was served
 */
async function serveStatic(res, urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    sendText(res, 400, "Bad request: malformed URL encoding.");
    return true;
  }
  if (decoded.includes("\0")) {
    sendText(res, 400, "Bad request.");
    return true;
  }

  const resolved = path.resolve(REPO_ROOT, "." + path.posix.normalize(decoded));
  if (resolved !== REPO_ROOT && !resolved.startsWith(REPO_ROOT + path.sep)) {
    sendText(res, 403, "Forbidden.");
    return true;
  }

  let target = resolved;
  try {
    let info = await stat(target);
    if (info.isDirectory()) {
      target = path.join(target, "index.html");
      info = await stat(target);
    }
    if (!info.isFile()) return false;

    const body = await readFile(target);
    const type = MIME[path.extname(target).toLowerCase()] || "application/octet-stream";
    res.writeHead(200, {
      "content-type": type,
      "content-length": body.length,
      "cache-control": "no-cache",
    });
    res.end(body);
    return true;
  } catch {
    return false;
  }
}

/**
 * Parse a numeric query parameter with a fallback and a guard.
 * @param {URLSearchParams} params
 * @param {string} key
 * @param {number} fallback
 * @returns {number}
 */
function numberParam(params, key, fallback) {
  const raw = params.get(key);
  if (raw === null || raw === "") return fallback;
  const value = Number(raw);
  return Number.isFinite(value) ? value : fallback;
}

/**
 * Turn a digit string like "112" or "1,1,2" into a digit array.
 * @param {string|null} raw
 * @returns {number[]}
 */
function parseDigits(raw) {
  if (!raw) return [];
  return raw
    .split(/[^0-3]+/)
    .filter((part) => part.length > 0)
    .join("")
    .split("")
    .map((char) => Number(char));
}

/* --------------------------------------------------------------------- API */

/**
 * Describe the API.
 * @returns {object}
 */
function apiIndex() {
  return {
    name: "DataServer",
    version: DATACORE_VERSION,
    description:
      "Read-only API over the canonical Laegna / Waveweaver number databases, powered by DataCore.",
    endpoints: [
      { path: "/api/health", description: "Liveness and version information." },
      { path: "/api/databases", description: "Every canonical database with chapter and row counts." },
      { path: "/api/database/:name", description: `One database (${Object.keys(DATABASE_FILES).join(", ")}).` },
      { path: "/api/database/:name/chapter?R=2", description: "One chapter of a database." },
      { path: "/api/number-space?R=2&base=4", description: "The decoded number space for one radius." },
      { path: "/api/decode?digits=112&R=2", description: "Decode digit glyphs into Laegna and Wave values." },
      { path: "/api/verify", description: "Regenerate the canonical databases and diff them live." },
      { path: "/api/extensions", description: "The extension pipeline that keeps the canonical file canonical." },
      { path: "/api/docs", description: "Available documentation files." },
      { path: "/api/doc/:name", description: "Raw Markdown of one documentation file." },
    ],
  };
}

/**
 * Handle an /api/* request.
 * @param {http.ServerResponse} res
 * @param {URL} url
 * @returns {Promise<void>}
 */
async function handleApi(res, url) {
  const parts = url.pathname.split("/").filter(Boolean); // ["api", ...]
  const [, resource, arg] = parts;
  const params = url.searchParams;

  if (!resource) {
    sendJson(res, 200, apiIndex());
    return;
  }

  switch (resource) {
    case "health": {
      const databases = await listDatabases();
      sendJson(res, 200, {
        status: "ok",
        service: "DataServer",
        version: DATACORE_VERSION,
        databases: databases.length,
        available: databases.filter((db) => !db.error).map((db) => db.name),
        uptimeSeconds: Math.round(process.uptime()),
      });
      return;
    }

    case "databases": {
      sendJson(res, 200, { databases: await listDatabases(), examples: await listExampleFiles() });
      return;
    }

    case "database": {
      if (!arg) {
        sendJson(res, 200, { databases: Object.keys(DATABASE_FILES) });
        return;
      }
      const data = await loadDatabase(arg);
      if (parts[3] === "chapter") {
        const R = numberParam(params, "R", 1);
        const chapter = (data.chapters || []).find((item) => Number(item.R) === R);
        if (!chapter) {
          sendJson(res, 404, { error: `No chapter with R=${R} in "${arg}".` });
          return;
        }
        sendJson(res, 200, chapter);
        return;
      }
      sendJson(res, 200, data);
      return;
    }

    case "number-space": {
      const R = numberParam(params, "R", 1);
      const base = numberParam(params, "base", 4);
      if (!(R > 0)) {
        sendJson(res, 400, { error: "R must be a positive number." });
        return;
      }
      const rows = numberList(R);
      const rib = new Rib(R, base);
      sendJson(res, 200, {
        R,
        base,
        bounds: { full: rib.B, half: rib.halfB },
        corners: { W: rib.W, V: rib.V, U: rib.U, UU: rib.UU },
        count: rows.length,
        rows,
      });
      return;
    }

    case "decode": {
      const R = numberParam(params, "R", 2);
      const base = numberParam(params, "base", 4);
      const digits = parseDigits(params.get("digits"));
      if (digits.length === 0) {
        sendJson(res, 400, { error: "Provide digits, for example /api/decode?digits=112&R=2" });
        return;
      }
      const rows = numberList(R);
      const row = rows.find(
        (candidate) =>
          Array.isArray(candidate.Laegna?.Digits) &&
          candidate.Laegna.Digits.length === digits.length &&
          candidate.Laegna.Digits.every((digit, index) => digit === digits[index])
      );
      sendJson(res, 200, {
        digits,
        R,
        base,
        glyphs: digits.map((digit) => DIGIT_LETTERS[digit] ?? "?").join(""),
        laegnaValue: LaegnaValueBase4(digits),
        waveValue: WaveweaverValueBase4(digits),
        waveDigits: WaveweaverDigitsBase4(digits),
        row: row ?? null,
      });
      return;
    }

    case "verify": {
      sendJson(res, 200, await runAllChecks());
      return;
    }

    case "extensions": {
      sendJson(res, 200, {
        pipeline: extensionPipeline.map((pass) => ({
          id: pass.id,
          source: pass.source,
          description: pass.description,
          requires: pass.requires,
        })),
      });
      return;
    }

    case "data-files": {
      sendJson(res, 200, await validateDataFiles());
      return;
    }

    case "dataset": {
      if (!arg) {
        sendJson(res, 200, { datasets: listDatasets() });
        return;
      }
      sendJson(res, 200, { name: arg, data: await loadDataset(arg) });
      return;
    }

    case "docs": {
      sendJson(res, 200, { docs: await listDocs() });
      return;
    }

    case "doc": {
      if (!arg) {
        sendJson(res, 200, { docs: await listDocs() });
        return;
      }
      const text = await loadDoc(arg);
      sendText(res, 200, text, "text/markdown; charset=utf-8");
      return;
    }

    default:
      sendJson(res, 404, { error: `Unknown API resource "${resource}".`, index: apiIndex() });
  }
}

/* ------------------------------------------------------------------ server */

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);

  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "GET,OPTIONS",
      "access-control-allow-headers": "content-type",
    });
    res.end();
    return;
  }

  if (req.method !== "GET" && req.method !== "HEAD") {
    sendJson(res, 405, { error: "DataServer is read-only: only GET is supported." });
    return;
  }

  try {
    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
      await handleApi(res, url);
      return;
    }

    if (await serveStatic(res, url.pathname)) return;

    sendText(
      res,
      404,
      "Not found.\n\nTry the API index at /api or the project site at /.\n"
    );
  } catch (error) {
    const status = error.statusCode || 500;
    sendJson(res, status, { error: error.message });
  }
});

server.listen(PORT, HOST, () => {
  const databases = Object.keys(DATABASE_FILES).join(", ");
  console.log(`DataServer listening on http://${HOST}:${PORT}`);
  console.log(`  API index : /api`);
  console.log(`  Verify    : /api/verify`);
  console.log(`  Databases : ${databases}`);
});

export { server };
