/**
 * DataServer / test / fuzz.test.js
 * ---------------------------------------------------------------------------
 * The canonical databases prove that the Python and JavaScript implementations
 * agree on the digit strings that happen to appear in `Examples/`. They say
 * nothing about the rest of the number space.
 *
 * This test closes that gap. It feeds a deterministic set of digit strings to
 * both implementations — every base-4 string of length 1..4, plus seeded random
 * longer ones — and requires identical results for the value functions, the
 * waveweaver digit expansion and the letter mapping.
 *
 * Why it matters: `decoder.py` is the reference. The JavaScript port may be
 * extended, but it must never disagree with the reference on a valid input.
 * A disagreement found here is either a bug in the port or a bug in the
 * reference — both are worth knowing before a canonical file is regenerated.
 *
 * The case list is deterministic (a seeded LCG, no `Math.random`), so a failure
 * is reproducible: the same digit string fails every run.
 */

import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  LaegnaValueBase4,
  WaveweaverValueBase4,
  WaveweaverDigitsBase4,
  num2let,
} from "../../DataCore/src/index.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EXAMPLES = path.resolve(HERE, "..", "..", "Examples");

/** Deterministic pseudo-random integers, so failures are reproducible. */
function makeRandom(seed) {
  let state = seed >>> 0;
  return () => {
    // Numerical Recipes LCG — small, stable, and not `Math.random`.
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function buildCases() {
  const cases = [];

  // Exhaustive: every base-4 string of length 1..4.
  for (let length = 1; length <= 4; length += 1) {
    const total = 4 ** length;
    for (let n = 0; n < total; n += 1) {
      const digits = [];
      let rest = n;
      for (let i = 0; i < length; i += 1) {
        digits.push(rest % 4);
        rest = Math.floor(rest / 4);
      }
      cases.push(digits.reverse());
    }
  }

  // Seeded random: longer strings, still valid base-4 digits.
  const random = makeRandom(20261129);
  for (let i = 0; i < 200; i += 1) {
    const length = 5 + Math.floor(random() * 8); // 5..12
    const digits = [];
    for (let j = 0; j < length; j += 1) digits.push(Math.floor(random() * 4));
    cases.push(digits);
  }

  return cases;
}

function runPython(cases) {
  const script = `
import json, sys
sys.path.insert(0, ${JSON.stringify(EXAMPLES)})
import decoder

cases = json.load(sys.stdin)
out = []
for digits in cases:
    out.append({
        "laegna": decoder.LaegnaValueBase4(digits),
        "wave": decoder.WaveweaverValueBase4(digits),
        "waveDigits": decoder.WaveweaverDigitsBase4(digits),
        "letters": decoder.num2let(digits),
    })
json.dump(out, sys.stdout)
`;

  const result = spawnSync("python3", ["-c", script], {
    input: JSON.stringify(cases),
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  });

  assert.equal(
    result.status,
    0,
    `python3 exited with ${result.status}: ${result.stderr?.slice(0, 800)}`,
  );
  return JSON.parse(result.stdout);
}

test("Python and JavaScript agree on every tested digit string", () => {
  const cases = buildCases();
  assert.ok(cases.length >= 500, `expected a meaningful case count, saw ${cases.length}`);

  const reference = runPython(cases);
  assert.equal(reference.length, cases.length);

  const mismatches = [];

  cases.forEach((digits, index) => {
    const expected = reference[index];
    const actual = {
      laegna: LaegnaValueBase4(digits),
      wave: WaveweaverValueBase4(digits),
      waveDigits: WaveweaverDigitsBase4(digits),
      letters: num2let(digits),
    };

    for (const field of ["laegna", "wave", "waveDigits", "letters"]) {
      try {
        assert.deepEqual(actual[field], expected[field]);
      } catch {
        mismatches.push(
          `digits [${digits.join(",")}] ${field}: js=${JSON.stringify(actual[field])} py=${JSON.stringify(expected[field])}`,
        );
      }
    }
  });

  assert.deepEqual(
    mismatches.slice(0, 5),
    [],
    `${mismatches.length} disagreement(s) between decoder.py and the JavaScript port`,
  );
});

test("the value functions are stable under re-entry (no shared mutable state)", () => {
  const digits = [1, 0, 3, 2];
  const first = [LaegnaValueBase4(digits), WaveweaverValueBase4(digits)];
  // Interleave other work, then repeat the same call.
  LaegnaValueBase4([3, 3, 3]);
  WaveweaverDigitsBase4([0, 1]);
  const second = [LaegnaValueBase4(digits), WaveweaverValueBase4(digits)];
  assert.deepEqual(second, first);
});
