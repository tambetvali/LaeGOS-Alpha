/**
 * DataCore / extensions.js
 * ---------------------------------------------------------------------------
 * Canonical JavaScript port of `LaeGOS-Skydrive/Examples/extensions.py`.
 *
 * Why extensions exist
 *   decoder.py produces the CANONICAL file (numbers.json / numbers.bin.json).
 *   That file must stay stable, because every other implementation and every
 *   consumer reads it. When the number space needs more features (bounds,
 *   float positions, octave layering, animation keyframes), those features are
 *   added as a POST-PROCESSING PASS over the canonical file instead of being
 *   baked into it. The initial implementation therefore stays canonical and
 *   untouched, and features remain additive.
 *
 * Each pass here mirrors one class in extensions.py:
 *   ExtChapterBounds  -> applyBounds
 *   ExtFloat          -> applyFloat      (requires Bounds)
 *   ExtOctave         -> applyOctave     (requires Bounds)
 *   ExtChapterOrder   -> applyOrder      (applied last: keeps "numbers" last)
 *
 * Numeric formatting note
 *   Python's `str(float)` always shows a decimal point ("0.0", "-200.0") and
 *   the percent strings in the databases depend on that. `pyFloatRepr`
 *   reproduces it so the generated strings match byte for byte.
 */

/**
 * Reproduce Python's `str()` for a float.
 *   pyFloatRepr(0)      === "0.0"
 *   pyFloatRepr(-200)   === "-200.0"
 *   pyFloatRepr(12.5)   === "12.5"
 * @param {number} value
 * @returns {string}
 */
export function pyFloatRepr(value) {
  if (!Number.isFinite(value)) return String(value);
  if (Number.isInteger(value)) {
    if (Math.abs(value) >= 1e16) return value.toExponential();
    return value.toString() + ".0";
  }
  return value.toString();
}

/**
 * Deep clone plain JSON data (objects/arrays/primitives).
 * @template T
 * @param {T} value
 * @returns {T}
 */
export function cloneJson(value) {
  if (Array.isArray(value)) return value.map((item) => cloneJson(item));
  if (value && typeof value === "object") {
    const out = {};
    for (const [key, item] of Object.entries(value)) out[key] = cloneJson(item);
    return out;
  }
  return value;
}

/**
 * Boundary constants for one chapter.
 *
 *   R = 0.5  -> bounded 6, full 2, half 1   (the tiny binary space)
 *   otherwise -> bounded base**R + 4, full base**R, half base**R / 2
 *
 * @param {{R: number, base: number}} chapter
 * @returns {{bounded: number, full: number, half: number}}
 */
export function chapterBounds(chapter) {
  if (chapter.R === 0.5) {
    return { bounded: 2 + 4, full: 2, half: 1 };
  }
  const full = chapter.base ** chapter.R;
  return { bounded: full + 4, full, half: full / 2 };
}

/**
 * ExtChapterBounds: attach `Bounds` to every chapter.
 * @param {object} data canonical database
 * @returns {object} same object, mutated in place (like the Python pass)
 */
export function applyBounds(data) {
  for (const chapter of data.chapters) {
    chapter.Bounds = chapterBounds(chapter);
  }
  return data;
}

/**
 * Resolve a Decimal position for the Float pass, mirroring ExtFloat.
 *
 *   "2inf" -> full, "0" -> 0, below half+0.5 -> int-1, otherwise int
 *
 * @param {string|number} decimalNum
 * @param {{full: number, half: number}} bounds
 * @returns {number}
 */
function floatPosition(decimalNum, bounds) {
  if (decimalNum === "2inf") return bounds.full;
  if (decimalNum === "0") return 0;
  const asNumber = Number(decimalNum);
  if (asNumber < bounds.half + 0.5) return Math.trunc(asNumber) - 1;
  return Math.trunc(asNumber);
}

/**
 * Resolve a Signed position for the Float pass, mirroring ExtFloat.
 * @param {string|number} signed
 * @param {{half: number}} bounds
 * @returns {number}
 */
function floatSignedPosition(signed, bounds) {
  if (signed === "-inf") return -bounds.half;
  if (signed === "+inf") return bounds.half;
  if (signed === "-0" || signed === "+0") return 0;
  return Math.trunc(Number(signed));
}

/**
 * ExtFloat: attach `Float` to every number row.
 *
 * Percentages are relative to the chapter bounds:
 *   Value.Percents  = position / full * 100  ("0.0%" .. "100.0%")
 *   Value.Units     = position / full
 *   Num             = floor(Value percent)   ("0%" .. "100%")
 *   Signed.Percents = signedPosition / half * 200  ("-200.0%" .. "200.0%")
 *   Signed.Units    = signedPosition / half * 2
 *
 * Requires applyBounds to have run.
 *
 * @param {object} data
 * @returns {object}
 */
export function applyFloat(data) {
  for (const chapter of data.chapters) {
    const bounds = chapter.Bounds;
    for (const number of chapter.numbers) {
      const floating = { Num: null, Value: {}, Signed: {} };

      const position = floatPosition(number.Decimal.Num, bounds);
      floating.Value.Percents = pyFloatRepr((position / bounds.full) * 100) + "%";
      floating.Value.Units = (position / bounds.full) * 1;
      floating.Num = String(Math.floor((position / bounds.full) * 100)) + "%";

      const signedPosition = floatSignedPosition(number.Decimal.Signed, bounds);
      floating.Signed.Percents = pyFloatRepr((signedPosition / bounds.half) * 200) + "%";
      floating.Signed.Units = (signedPosition / bounds.half) * 2;

      number.Float = floating;
    }
  }
  return data;
}

/**
 * Python bin(n-1)[2:] length: the bit width of n-1. Used as the "square"
 * octave multiplier.
 * @param {number} n
 * @returns {number}
 */
function squareMultiplier(n) {
  return Math.trunc(n - 1).toString(2).length;
}

/**
 * Twice-applied square multiplier: the "quad" octave multiplier.
 * @param {number} n
 * @returns {number}
 */
function quadMultiplier(n) {
  return squareMultiplier(squareMultiplier(n));
}

/**
 * Lower octave of a position.
 * @param {number} n
 * @returns {number}
 */
function lowerOct(n) {
  if (n < 0) return -lowerOct(-n);
  if (n >= 2) return squareMultiplier(n);
  if (n === 1) return 0.5;
  return 0;
}

/**
 * Higher octave of a position.
 * @param {number} n
 * @returns {number}
 */
function higherOct(n) {
  if (n < 0) return -higherOct(-n);
  if (n >= 4) return quadMultiplier(n);
  if (n === 3) return 0.5;
  if (n === 2) return 0.25;
  if (n === 1) return 0.25;
  return 0;
}

/**
 * ExtOctave: attach `Octave` to every number row.
 *
 * The zero rows are special-cased: "-0" maps to half, "+0" maps to half+1,
 * so the two zeroes land on distinct octave positions.
 *
 * Requires applyBounds to have run.
 *
 * @param {object} data
 * @returns {object}
 */
export function applyOctave(data) {
  for (const chapter of data.chapters) {
    const bounds = chapter.Bounds;
    for (const number of chapter.numbers) {
      const octave = { Num: null, Lower: {}, Higher: {} };

      const rawPosition = number.Decimal.Num;
      const rawSigned = number.Decimal.Signed;

      let position = rawPosition;
      if (position === "2inf") position = bounds.full;
      else if (position === "0") position = 0;

      if (rawSigned === "-0") position = Math.trunc(bounds.half);
      else if (rawSigned === "+0") position = Math.trunc(bounds.half + 1);
      else position = Math.trunc(Number(position));

      let sposition = rawSigned;
      if (sposition === "-inf") sposition = -bounds.half;
      else if (sposition === "+inf") sposition = bounds.half;

      if (sposition === "-0") sposition = 0;
      else if (sposition === "+0") sposition = 0;
      else sposition = Math.trunc(Number(sposition));

      octave.Lower.Num = lowerOct(position);
      octave.Lower.Signed = lowerOct(sposition);
      octave.Lower.D = position;
      octave.Lower.sD = sposition;

      octave.Higher.Num = higherOct(position);
      octave.Higher.Signed = higherOct(sposition);

      octave.Num = octave.Lower.Num;

      number.Octave = octave;
    }
  }
  return data;
}

/**
 * ExtAnimator side effect: copy the active glyph into the Decimal block.
 *
 * In extensions.py the Animator builds its playback rows with
 * `pnumber["T"] = number["Decimal"]` — an alias, not a copy — and then writes
 * `T["Laegna"]` / `T["Wave"]`. That assignment therefore mutates the shared
 * Decimal block of the canonical data, which is why complete.json carries
 * `Decimal.Laegna` and `Decimal.Wave` on every row even though decoder.py
 * never emits them.
 *
 * The glyph source depends on the chapter:
 *   R = 0.5 (the tiny binary space) -> the Bin form ("W", "VU", ...)
 *   otherwise                      -> the Num form ("W", "II", ...)
 *
 * @param {object} data
 * @returns {object}
 */
export function applyDecimalGlyphs(data) {
  for (const chapter of data.chapters) {
    const binary = chapter.R === 0.5;
    for (const number of chapter.numbers) {
      const laegna = number.Laegna || {};
      const wave = number.Wave || {};
      number.Decimal.Laegna = binary ? laegna.Bin : laegna.Num;
      number.Decimal.Wave = binary ? wave.Bin : wave.Num;
    }
  }
  return data;
}

/**
 * ExtChapterOrder: rebuild each chapter so that `numbers` is the LAST key.
 *
 * The canonical files keep the long row array last for readability and for
 * diff stability, so this pass is applied after the feature passes.
 *
 * @param {object} data
 * @returns {object}
 */
export function applyOrder(data) {
  for (const chapter of data.chapters) {
    const nums = chapter.numbers;
    delete chapter.numbers;
    chapter.numbers = nums;
  }
  return data;
}

/**
 * Run the full extension pipeline over one canonical database, in the order
 * the canonical script intends:
 *
 *   1. Bounds        (needed by Float and Octave)
 *   2. Float
 *   3. Octave
 *   4. DecimalGlyphs (Animator side effect: Decimal.Laegna / Decimal.Wave)
 *   5. Order         (so `numbers` stays last)
 *
 * The input is not mutated; a clone is returned.
 *
 * @param {object} data canonical database (numbers.json shaped)
 * @returns {object} extended database (complete.json shaped)
 */
export function applyExtensions(data) {
  const working = cloneJson(data);
  applyBounds(working);
  applyFloat(working);
  applyOctave(working);
  applyDecimalGlyphs(working);
  applyOrder(working);
  return working;
}

/**
 * The extension pipeline as data, so servers, docs and UIs can list the
 * passes without hard-coding them.
 *
 * @type {{id: string, source: string, description: string, requires: string[], apply: (data: object) => object}[]}
 */
export const extensionPipeline = [
  {
    id: "bounds",
    source: "ExtChapterBounds",
    description: "Adds chapter Bounds {bounded, full, half}.",
    requires: [],
    apply: applyBounds,
  },
  {
    id: "float",
    source: "ExtFloat",
    description: "Adds Float {Num, Value, Signed} percentages and units.",
    requires: ["bounds"],
    apply: applyFloat,
  },
  {
    id: "octave",
    source: "ExtOctave",
    description: "Adds Octave {Num, Lower, Higher} layered positions.",
    requires: ["bounds"],
    apply: applyOctave,
  },
  {
    id: "decimal-glyphs",
    source: "ExtAnimator (alias side effect)",
    description: "Copies the active glyph into Decimal.Laegna and Decimal.Wave.",
    requires: [],
    apply: applyDecimalGlyphs,
  },
  {
    id: "order",
    source: "ExtChapterOrder",
    description: "Re-inserts chapter numbers last, keeping files diff-stable.",
    requires: [],
    apply: applyOrder,
  },
];

/**
 * Merge several canonical databases into one, chapter by chapter.
 *
 * Chapter-level extra keys (for example `special: "binary"` on the tiny
 * binary chapter) are preserved, because the merge is a concatenation of the
 * chapters as they are, not a normalisation.
 *
 * @param {object[]} databases databases in the order they should appear
 * @param {object} [meta] optional meta override
 * @returns {{meta: object, chapters: object[]}}
 */
export function mergeDatabases(databases, meta) {
  const chapters = [];
  for (const db of databases) {
    for (const chapter of db.chapters || []) chapters.push(cloneJson(chapter));
  }
  const first = databases[0] || {};
  return {
    meta: meta ? cloneJson(meta) : cloneJson(first.meta || { version: 1 }),
    chapters,
  };
}
