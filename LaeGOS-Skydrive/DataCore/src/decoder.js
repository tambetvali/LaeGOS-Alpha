/**
 * DataCore / decoder.js
 * ---------------------------------------------------------------------------
 * Canonical JavaScript port of `LaeGOS-Skydrive/Examples/decoder.py`.
 *
 * decoder.py is the hand-written, authoritative decoder: it decodes the
 * abstract Laegna number space into its concrete export format. This module
 * reproduces it function for function, so that JavaScript consumers
 * (DataServer, DataLib, DataCode, third-party tools) can generate exactly the
 * same bytes as the canonical Python script.
 *
 * The compatibility contract is enforced by tests:
 *   - DataServer/test/decoder-compat.test.js  (JS side)
 *   - Examples/test_numberdatabase.py         (Python side)
 * Both compare against the same checked-in JSON databases, so they cannot
 * drift apart silently.
 *
 * Nothing here may be "improved" without regenerating the canonical
 * databases, because the databases are the specification.
 *
 * Terminology
 *   - Laegna / base-4 number: a list of digits, each 0..3, written I O A E.
 *   - Wave (Waveweaver): the same digit list read through a digit-pair
 *     permutation that only engages after a digit 1 or 2.
 *   - R: the "radius"/length of the number space. R digits => 4**R raw
 *     numbers, plus 4 special rows (see numberList).
 */

/** Digit glyphs for 0..3. Order is fixed: I=0, O=1, A=2, E=3. */
export const DIGIT_LETTERS = ["I", "O", "A", "E"];

/**
 * Hex table: two Laegna digits (row, column) collapse into one hex glyph.
 * Indexed as HEX_TABLE[first][second].
 */
export const HEX_TABLE = [
  ["K", "J", "I", "L"],
  ["Q", "P", "O", "P"],
  ["C", "B", "A", "B"],
  ["G", "F", "E", "F"],
];

/**
 * Binary table: one Laegna digit expands into two binary glyphs (1 => "O",
 * 2 => "A"). So I => OO, O => OA, A => AO, E => AA.
 */
export const BIN_TABLE = {
  0: [1, 1], // I -> OO
  1: [1, 2], // O -> OA
  2: [2, 1], // A -> AO
  3: [2, 2], // E -> AA
};

/** Glyphs used for the four special rows (negative infinity, -0, +0, +inf). */
export const SPECIAL_GLYPHS = "WVU\u2229"; // W V U ∩

/**
 * Plain positional (Laegna) value of a digit list, 1-based.
 *
 *   LaegnaValueBase4([0])       === 1
 *   LaegnaValueBase4([1, 0])    === 5      (1*4 + 0, +1)
 *   LaegnaValueBase4([1, 1, 2]) === 23     (1*16 + 1*4 + 2, +1)
 *
 * @param {number[]} digits digits 0..3, most significant first
 * @returns {number} 1-based value
 */
export function LaegnaValueBase4(digits) {
  let mult = 4 ** (digits.length - 1);
  let value = 0;
  for (let i = 0; i < digits.length; i += 1) {
    value += digits[i] * mult;
    mult = Math.floor(mult / 4);
  }
  return value + 1;
}

/**
 * Permute a digit list into Waveweaver order.
 *
 * The rule (identical to decoder.py) looks at the PREVIOUS digit:
 *   - if the previous digit is 1 or 2, swap 1 <-> 2
 *   - then, if the previous digit is 1 or 2, map 0->1, 1->0, 2->3, 3->2
 *
 * Note the second rule sees the already-swapped digit, exactly as in Python.
 *
 *   WaveweaverDigitsBase4([1, 0]) === [1, 1]
 *   WaveweaverDigitsBase4([0, 3]) === [0, 3]   (previous digit 0 => untouched)
 *
 * @param {number[]} digitsIn
 * @returns {number[]}
 */
export function WaveweaverDigitsBase4(digitsIn) {
  const digitsOut = [];
  for (let i = 0; i < digitsIn.length; i += 1) {
    let digit = digitsIn[i];
    if (i > 0) {
      const prev = digitsIn[i - 1];
      if (prev === 1 || prev === 2) {
        if (digit === 1) digit = 2;
        else if (digit === 2) digit = 1;
      }
      if (prev === 1 || prev === 2) {
        if (digit === 0) digit = 1;
        else if (digit === 1) digit = 0;
        else if (digit === 2) digit = 3;
        else if (digit === 3) digit = 2;
      }
    }
    digitsOut.push(digit);
  }
  return digitsOut;
}

/**
 * Waveweaver value of a digit list, 1-based: the positional value of the
 * permuted digits. This is what gives the Wave column its own ordering.
 *
 *   WaveweaverValueBase4([0, 0]) === 1
 *   WaveweaverValueBase4([1, 0]) === 6
 *
 * @param {number[]} digits
 * @returns {number} 1-based wave position
 */
export function WaveweaverValueBase4(digits) {
  let mult = 4 ** (digits.length - 1);
  let value = 0;
  for (let i = 0; i < digits.length; i += 1) {
    let digit = digits[i];
    if (i > 0) {
      const prev = digits[i - 1];
      if (prev === 1 || prev === 2) {
        if (digit === 1) digit = 2;
        else if (digit === 2) digit = 1;
      }
      if (prev === 1 || prev === 2) {
        if (digit === 0) digit = 1;
        else if (digit === 1) digit = 0;
        else if (digit === 2) digit = 3;
        else if (digit === 3) digit = 2;
      }
    }
    value += digit * mult;
    mult = Math.floor(mult / 4);
  }
  return value + 1;
}

/**
 * Render a digit list as Laegna glyphs.
 *   num2let([0, 1, 2, 3]) === "IOAE"
 * A single digit is accepted as a convenience: num2let(0) === "I".
 * @param {number[]|number} digits
 * @returns {string}
 */
export function num2let(digits) {
  const list = Array.isArray(digits) ? digits : [digits];
  return list.map((d) => DIGIT_LETTERS[d]).join("");
}

/**
 * Flatten hex-pair cells back to plain digits (mirror of normalize_digits).
 * A cell such as [row, col] contributes only its column.
 * @param {Array<number|number[]>} digits
 * @returns {number[]}
 */
export function normalizeDigits(digits) {
  return digits.map((d) => (Array.isArray(d) && d.length === 2 ? d[1] : d));
}

/**
 * Collapse a digit list into hex glyphs, two digits per glyph.
 * Returns null when the length is odd (a half pair has no glyph).
 *
 *   num2hex([0, 0]) === "K"
 *   num2hex([0])    === null
 *
 * @param {Array<number|number[]>} digits
 * @returns {string|null}
 */
export function num2hex(digits) {
  const flat = normalizeDigits(digits);
  if (flat.length % 2 !== 0) return null;
  let out = "";
  for (let i = 0; i < flat.length; i += 2) {
    out += HEX_TABLE[flat[i]][flat[i + 1]];
  }
  return out;
}

/**
 * Expand a digit list into the O/A binary alphabet, two glyphs per digit.
 *
 *   num2bin([0]) === "OO"
 *   num2bin([1, 2]) === "OAAO"
 *
 * @param {Array<number|number[]>} digits
 * @returns {string}
 */
export function num2bin(digits) {
  const flat = normalizeDigits(digits);
  let out = "";
  for (const d of flat) {
    const pair = BIN_TABLE[d];
    out += pair[0] === 1 ? "O" : "A";
    out += pair[1] === 1 ? "O" : "A";
  }
  return out;
}

/**
 * Binary label for an "extreme" row: the glyph simply doubles.
 *   extremeBin("W") === "WW"
 * @param {string} label
 * @returns {string}
 */
export function extremeBin(label) {
  return label + label;
}

/**
 * Hex label of a Decimal column value. Only whole numbers have one.
 * Uppercase, mirroring Python's format(val, "X").
 *
 *   decimalHexLabel("10") === "A"
 *   decimalHexLabel(2.5)  === null
 *   decimalHexLabel("2inf") === null
 *
 * @param {string|number} decimalNum
 * @returns {string|null}
 */
export function decimalHexLabel(decimalNum) {
  const val = toWholeNumber(decimalNum);
  if (val === null) return null;
  return val < 0 ? "-" + (-val).toString(16).toUpperCase() : val.toString(16).toUpperCase();
}

/**
 * Binary label of a Decimal column value. Only whole numbers have one.
 *
 *   decimalBinLabel("10") === "1010"
 *   decimalBinLabel(2.5)  === null
 *
 * @param {string|number} decimalNum
 * @returns {string|null}
 */
export function decimalBinLabel(decimalNum) {
  const val = toWholeNumber(decimalNum);
  if (val === null) return null;
  return val < 0 ? "-" + (-val).toString(2) : val.toString(2);
}

/**
 * Coerce a Decimal column value to a whole number, or null when impossible.
 * Strings are parsed like Python's int(); non-integers and unparsable
 * strings ("2inf") give null instead of throwing.
 * @param {string|number} decimalNum
 * @returns {number|null}
 */
function toWholeNumber(decimalNum) {
  try {
    if (typeof decimalNum === "string") {
      const trimmed = decimalNum.trim();
      if (!/^[+-]?\d+$/.test(trimmed)) return null;
      return parseInt(trimmed, 10);
    }
    if (typeof decimalNum === "number" && Number.isFinite(decimalNum) && Number.isInteger(decimalNum)) {
      return decimalNum;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Enumerate every digit list of length R, most significant digit first.
 * Mirror of decoder.py's recursive countR generator.
 *
 *   countR(1) === [[0],[1],[2],[3]]
 *   countR(2).length === 16
 *
 * The digit length is rounded up to at least one, because the tiny binary
 * database uses R = 0.5: the canonical script allocates 4 ** 0.5 = 2 slots for
 * it, which is one binary digit.
 *
 * @param {number} R
 * @param {number[]} [prefix]
 * @param {number} [base=4]
 * @returns {number[][]}
 */
export function countR(R, prefix = [], base = 4) {
  const length = Math.max(1, Math.round(R));
  const out = [];
  for (let dig = 0; dig < base; dig += 1) {
    if (length === 1) {
      out.push([...prefix, dig]);
    } else {
      out.push(...countR(length - 1, [...prefix, dig], base));
    }
  }
  return out;
}

/**
 * Hex label for a Wave/Laegna glyph string.
 *
 * Rules, in order:
 *   1. A run of one repeated special glyph (W, V, U, ∩) of even length
 *      collapses to half as many glyphs: "WW" -> "W", "∩∩∩∩" -> "∩∩".
 *   2. Odd R has no hex label at all (a half pair).
 *   3. Otherwise the glyphs are converted to digits and paired via num2hex.
 *
 * @param {string} numStr
 * @param {number} R
 * @returns {string|null}
 */
export function laegnaWaveHexLabel(numStr, R) {
  const first = numStr[0];
  const allSame = numStr.length > 0 && [...numStr].every((ch) => ch === first);
  if (allSame && SPECIAL_GLYPHS.includes(first) && numStr.length % 2 === 0) {
    return first.repeat(numStr.length / 2);
  }
  if (R % 2 !== 0) return null;
  const letterToDigit = { I: 0, O: 1, A: 2, E: 3 };
  const digits = [];
  for (const ch of numStr) {
    if (ch in letterToDigit) digits.push(letterToDigit[ch]);
  }
  if (digits.length % 2 !== 0) return null;
  return num2hex(digits);
}

/**
 * Build one complete number space of radius R, exactly as decoder.py's
 * numberlist() does.
 *
 * Row layout (4**R + 4 rows in total):
 *   1. negative infinity          Decimal "0"    Wave "W"*R
 *   2. 4**R/2 negative rows       Decimal 1..    Signed idx-8
 *   3. -0                         Decimal half+0.5
 *   4. +0                         Decimal half+0.5
 *   5. 4**R/2 positive rows       Decimal half+1.. Signed "+1"..
 *   6. positive infinity          Decimal "2inf" Wave "∩"*R
 *
 * The Wave column and the Laegna column are filled by two DIFFERENT
 * position functions (WaveweaverValueBase4 vs LaegnaValueBase4), so from
 * R >= 2 onward the same row can carry different glyphs in the two columns.
 * That divergence is intentional and part of the specification.
 *
 * @param {number} [R=1] positive integer radius
 * @returns {Array<object>} rows of {Decimal, Wave, Laegna}
 */
export function numberList(R = 1, base = 4) {
  const length = Math.max(1, Math.round(R));
  const total = base ** length;
  const fullnumbers = Array.from({ length: total }, () => ({
    Decimal: {},
    Wave: {},
    Laegna: {},
  }));

  for (const num of countR(R, [], base)) {
    const wIdx = WaveweaverValueBase4(num) - 1;
    const lIdx = LaegnaValueBase4(num) - 1;
    const glyphs = num2let(num);

    fullnumbers[wIdx].Wave.Num = glyphs;
    fullnumbers[wIdx].Wave.Digits = [...num];

    fullnumbers[lIdx].Laegna.Num = glyphs;
    fullnumbers[lIdx].Laegna.Digits = [...num];
  }

  const numbers = [];

  // Negative infinity.
  const wInf = "W".repeat(length);
  numbers.push({
    Decimal: { Num: "0", Signed: "-inf", Hex: decimalHexLabel("0"), Bin: decimalBinLabel("0") },
    Wave: { Num: wInf, Hex: laegnaWaveHexLabel(wInf, R), Bin: extremeBin(wInf) },
    Laegna: { Num: wInf, Hex: laegnaWaveHexLabel(wInf, R), Bin: extremeBin(wInf) },
  });

  const half = Math.floor(total / 2);
  const offsetSigned = Math.floor(4 ** 2 / 2); // 8, fixed by the canonical script

  // Negative side.
  for (let idx = 0; idx < half; idx += 1) {
    const dec = String(idx + 1);
    const signed = String(idx - offsetSigned);
    fullnumbers[idx].Decimal = {
      Num: dec,
      Signed: signed,
      Hex: decimalHexLabel(dec),
      Bin: decimalBinLabel(dec),
    };
    finishRow(fullnumbers[idx], R);
    numbers.push(fullnumbers[idx]);
  }

  const midVal = half + 0.5;

  // -0 and +0.
  const vZero = "V".repeat(length);
  numbers.push({
    Decimal: { Num: midVal, Signed: "-0", Hex: decimalHexLabel(midVal), Bin: null },
    Wave: { Num: vZero, Hex: laegnaWaveHexLabel(vZero, R), Bin: extremeBin(vZero) },
    Laegna: { Num: vZero, Hex: laegnaWaveHexLabel(vZero, R), Bin: extremeBin(vZero) },
  });

  const uZero = "U".repeat(length);
  numbers.push({
    Decimal: { Num: midVal, Signed: "+0", Hex: decimalHexLabel(midVal), Bin: null },
    Wave: { Num: uZero, Hex: laegnaWaveHexLabel(uZero, R), Bin: extremeBin(uZero) },
    Laegna: { Num: uZero, Hex: laegnaWaveHexLabel(uZero, R), Bin: extremeBin(uZero) },
  });

  // Positive side.
  for (let idx = 0; idx < half; idx += 1) {
    const base = idx + half;
    const dec = String(base + 1);
    const signed = "+" + String(idx + 1);
    fullnumbers[base].Decimal = {
      Num: dec,
      Signed: signed,
      Hex: decimalHexLabel(dec),
      Bin: decimalBinLabel(dec),
    };
    finishRow(fullnumbers[base], R);
    numbers.push(fullnumbers[base]);
  }

  // Positive infinity.
  const infGlyph = "\u2229".repeat(length);
  numbers.push({
    Decimal: { Num: "2inf", Signed: "+inf", Hex: null, Bin: null },
    Wave: { Num: infGlyph, Hex: laegnaWaveHexLabel(infGlyph, R), Bin: extremeBin(infGlyph) },
    Laegna: { Num: infGlyph, Hex: laegnaWaveHexLabel(infGlyph, R), Bin: extremeBin(infGlyph) },
  });

  return numbers;
}

/**
 * Rows of the tiny binary database, `Examples/numbers.bin.json`.
 *
 * This database is canonical too, but it is a deliberately MINIMAL export: each
 * row keeps only the binary column, a single glyph, and drops the Num / Digits /
 * Hex columns that the full base-4 export carries. Its negative-side row is
 * signed "-1" (not "-8") because it has a single binary digit.
 *
 * DataCore reproduces it exactly instead of "upgrading" it, so the file stays
 * canonical and every other implementation can diff against it.
 *
 * @returns {Array<object>}
 */
export function tinyBinaryNumberList() {
  const rows = [
    // Decimal block                                     glyph, and where it comes from
    [{ Num: "0", Signed: "-inf", Hex: "0", Bin: "0" }, "W"], // negative infinity
    [{ Num: "1", Signed: "-1", Hex: "1", Bin: "1" }, num2let([1])], // digit 1 -> "O"
    [{ Num: 1.5, Signed: "-0", Hex: null, Bin: null }, "V"], // negative zero
    [{ Num: 1.5, Signed: "+0", Hex: null, Bin: null }, "U"], // positive zero
    [{ Num: "2", Signed: "+1", Hex: "2", Bin: "10" }, num2let([2])], // digit 2 -> "A"
    [{ Num: "2inf", Signed: "+inf", Hex: null, Bin: null }, "\u2229"], // positive infinity
  ];

  return rows.map(([decimal, glyph]) => ({
    Decimal: { ...decimal },
    Wave: { Bin: glyph },
    Laegna: { Bin: glyph },
  }));
}

/**
 * Build the canonical tiny binary database as a complete database object.
 * @returns {{meta: object, chapters: Array<object>}}
 */
export function buildTinyBinaryDatabase() {
  return {
    meta: { version: 1, description: "Laegna / Waveweaver tiny number system" },
    chapters: [
      {
        R: 0.5,
        base: 2,
        special: "binary",
        numbers: tinyBinaryNumberList(),
      },
    ],
  };
}

/**
 * Fill the Wave/Laegna Hex and Bin columns of one row in place.
 * @param {{Wave: object, Laegna: object}} row
 * @param {number} R
 */
function finishRow(row, R) {
  for (const column of [row.Wave, row.Laegna]) {
    column.Hex = laegnaWaveHexLabel(column.Num, R);
    column.Bin = num2bin(column.Digits);
  }
}

/**
 * A Rib is one radius of the number space: the rows plus the boundary
 * constants that the extensions and the UI use.
 */
export class Rib {
  /**
   * @param {number} R radius (digit length)
   * @param {number} [b=4] base
   */
  constructor(R, b = 4) {
    this.R = R;
    this.b = b;
    this.numbers = numberList(R, b);
    this.B = b ** R;
    this.halfB = this.B / 2;
    /** @type {[number, number]} negative infinity */
    this.W = [0, -this.halfB - 2];
    /** @type {[number, number]} -0 */
    this.V = [this.halfB, -1];
    /** @type {[number, number]} +0 */
    this.U = [this.halfB + 1, 1];
    /** @type {[number, number]} positive infinity */
    this.UU = [this.B, this.halfB + 2];
  }

  get length() {
    return this.numbers.length;
  }

  /** @returns {Array<object>} */
  toList() {
    return this.numbers;
  }

  /** @returns {{R: number, base: number, B: number, numbers: Array<object>}} */
  toJson() {
    return { R: this.R, base: this.b, B: this.B, numbers: this.numbers };
  }
}

/**
 * A MathScript is an ordered stack of Ribs: the export unit written to
 * numbers.json.
 */
export class MathScript {
  /**
   * @param {number[]} [RList=[1,2,3,4]]
   * @param {number} [base=4]
   * @param {string} [description] meta description override
   */
  constructor(RList = [1, 2, 3, 4], base = 4, description = "Laegna / Waveweaver number system export") {
    this.RList = RList;
    this.base = base;
    this.description = description;
    this.chapters = RList.map((R) => new Rib(R, base));
  }

  get length() {
    return this.chapters.reduce((sum, ch) => sum + ch.length, 0);
  }

  /** @returns {Array<Array<object>>} */
  toList() {
    return this.chapters.map((ch) => ch.toList());
  }

  /** @returns {{meta: object, chapters: Array<object>}} */
  toJson() {
    return {
      meta: { version: 1, description: this.description },
      chapters: this.chapters.map((ch) => ({ R: ch.R, base: ch.b, numbers: ch.toList() })),
    };
  }
}

/**
 * Build a canonical database object in the exact shape of the files written by
 * decoder.py (`Examples/numbers.json`, `Examples/numbers.bin.json`).
 *
 * @param {number[]} [RList=[1,2,3,4]] radii, one chapter each
 * @param {number} [base=4] base
 * @param {object} [options]
 * @param {string} [options.description] meta.description
 * @param {string|Record<string,string>} [options.special] chapter `special`
 *   flag, either for every chapter or keyed by R (e.g. "binary")
 * @returns {{meta: object, chapters: Array<object>}}
 */
export function buildDatabase(RList = [1, 2, 3, 4], base = 4, options = {}) {
  const {
    description = "Laegna / Waveweaver number system export",
    special = null,
  } = options;

  const json = new MathScript(RList, base, description).toJson();
  if (special) {
    for (const chapter of json.chapters) {
      const flag = typeof special === "string" ? special : special[String(chapter.R)];
      if (!flag) continue;
      // Rebuild the chapter so `special` sits before `numbers`, as in the
      // canonical file.
      const numbers = chapter.numbers;
      const rebuilt = { R: chapter.R, base: chapter.base, special: flag, numbers };
      for (const key of Object.keys(chapter)) delete chapter[key];
      Object.assign(chapter, rebuilt);
    }
  }
  return json;
}
