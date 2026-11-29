/**
 * DataCore — canonical Laegna / Waveweaver number space, in JavaScript.
 *
 * Single entry point for every Data* project (DataServer, DataCode, DataLib,
 * DataGfx) and for third-party implementations that want to be
 * database-compatible with the canonical Python scripts:
 *
 *   Examples/decoder.py     -> src/decoder.js
 *   Examples/extensions.py  -> src/extensions.js
 *
 * Quick start
 * -----------
 *   import { buildDatabase, applyExtensions, numberList } from "./DataCore/src/index.js";
 *
 *   buildDatabase([1, 2, 3, 4], 4);   // the canonical Examples/numbers.json
 *   buildTinyBinaryDatabase();        // the canonical Examples/numbers.bin.json
 *   applyExtensions(merged);          // the canonical Examples/complete.json
 *
 * The three canonical JSON databases are reproduced field for field; the
 * DataServer test suite proves it (see DataServer/test/compatibility.test.js).
 */

export const DATACORE_VERSION = "1.0.0";

export {
  // Digit tables and glyphs
  DIGIT_LETTERS,
  HEX_TABLE,
  BIN_TABLE,
  SPECIAL_GLYPHS,

  // Value functions (the two orderings of the same digits)
  LaegnaValueBase4,
  WaveweaverValueBase4,
  WaveweaverDigitsBase4,

  // Glyph and label helpers
  num2let,
  normalizeDigits,
  num2hex,
  num2bin,
  extremeBin,
  decimalHexLabel,
  decimalBinLabel,
  laegnaWaveHexLabel,

  // Enumeration and number space
  countR,
  numberList,
  tinyBinaryNumberList,
  Rib,
  MathScript,

  // Database builders
  buildDatabase,
  buildTinyBinaryDatabase,
} from "./decoder.js";

export {
  // Extension passes, in canonical order
  chapterBounds,
  applyBounds,
  applyFloat,
  applyOctave,
  applyDecimalGlyphs,
  applyOrder,
  applyExtensions,
  mergeDatabases,
  extensionPipeline,
} from "./extensions.js";
