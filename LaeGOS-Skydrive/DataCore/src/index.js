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
 *   import { buildDatabase, applyExtensions, mergeDatabases } from "laegos-datacore";
 *
 *   const canonical = buildDatabase([1, 2, 3, 4], 4); // numbers.json shape
 *   const extended  = applyExtensions(canonical);     // complete.json shape
 *
 * Compatibility contract
 * ----------------------
 * `buildDatabase` must equal `Examples/numbers.json` and
 * `Examples/numbers.bin.json`, and
 * `applyExtensions(mergeDatabases([bin, numbers]))` must equal
 * `Examples/complete.json`. `npm test` in DataServer enforces both.
 *
 * @module laegos-datacore
 */

export {
  // Number-space decoding (decoder.py)
  DIGIT_LETTERS,
  HEX_TABLE,
  BIN_TABLE,
  SPECIAL_GLYPHS,
  num2let,
  normalizeDigits,
  num2hex,
  num2bin,
  extremeBin,
  decimalHexLabel,
  decimalBinLabel,
  countR,
  laegnaWaveHexLabel,
  numberList,
  LaegnaValueBase4,
  WaveweaverDigitsBase4,
  WaveweaverValueBase4,
  Rib,
  MathScript,
  buildDatabase,
} from "./decoder.js";

export {
  // Feature passes that keep the canonical file canonical (extensions.py)
  pyFloatRepr,
  cloneJson,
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

/** Library version, kept in sync with package.json. */
export const DATACORE_VERSION = "1.0.0";
