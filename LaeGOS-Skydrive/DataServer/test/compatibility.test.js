/**
 * Unit tests: number-database compatibility.
 *
 * These tests are the contract between the hand-written Python scripts
 * (decoder.py / extensions.py), the checked-in canonical JSON databases and
 * the JavaScript implementations in DataCore.
 *
 * Run with:  npm test        (inside LaeGOS-Skydrive/DataServer)
 */

import test from "node:test";
import assert from "node:assert/strict";

import {
  validate as validateDataFiles,
  loadDataset,
  listDatasets,
} from "../src/datafiles.js";

import {
  buildDatabase,
  buildTinyBinaryDatabase,
  applyExtensions,
  mergeDatabases,
  numberList,
  Rib,
  MathScript,
  LaegnaValueBase4,
  WaveweaverValueBase4,
  WaveweaverDigitsBase4,
  num2let,
  num2hex,
  num2bin,
  countR,
  laegnaWaveHexLabel,
  DIGIT_LETTERS,
  extensionPipeline,
} from "../../DataCore/src/index.js";

import { loadDatabase } from "../src/databases.js";
import { regenerateNumbers, regenerateBin, regenerateComplete, runAllChecks, deepDiff } from "../src/compatibility.js";

/* ------------------------------------------------------------------------- */
/* 1. Canonical database compatibility                                       */
/* ------------------------------------------------------------------------- */

test("numbers.json is reproduced exactly by DataCore", async () => {
  const canonical = await loadDatabase("numbers");
  const generated = regenerateNumbers();
  assert.deepEqual(deepDiff(generated, canonical), [], "numbers.json mismatch");
});

test("numbers.bin.json is reproduced exactly by DataCore", async () => {
  const canonical = await loadDatabase("bin");
  const generated = regenerateBin();
  assert.deepEqual(deepDiff(generated, canonical), [], "numbers.bin.json mismatch");
});

test("complete.json is reproduced exactly by DataCore (extensions included)", async () => {
  const canonical = await loadDatabase("complete");
  const generated = regenerateComplete();
  assert.deepEqual(deepDiff(generated, canonical), [], "complete.json mismatch");
});

test("every canonical check passes as a group", async () => {
  const result = await runAllChecks();
  assert.equal(result.ok, true, JSON.stringify(result.checks.filter((c) => !c.ok), null, 2));
  assert.equal(result.checks.length, 3);
});

/* ------------------------------------------------------------------------- */
/* 2. Structural facts the databases must have                              */
/* ------------------------------------------------------------------------- */

test("base-4 chapters have the documented row counts", async () => {
  const data = await loadDatabase("numbers");
  const counts = data.chapters.map((chapter) => [chapter.R, chapter.numbers.length]);
  assert.deepEqual(counts, [
    [1, 8],
    [2, 20],
    [3, 68],
    [4, 260],
  ]);
});

test("chapter bounds follow the canonical formula", async () => {
  const data = await loadDatabase("complete");
  const bounds = data.chapters.map((chapter) => chapter.Bounds);
  assert.deepEqual(bounds, [
    { bounded: 6, full: 2, half: 1 },
    { bounded: 8, full: 4, half: 2 },
    { bounded: 20, full: 16, half: 8 },
    { bounded: 68, full: 64, half: 32 },
    { bounded: 260, full: 256, half: 128 },
  ]);
});

test("R = 4 chapter contains 4**4 + 4 rows (numbers plus infinity padding)", () => {
  assert.equal(numberList(4).length, 260);
  assert.equal(new Rib(4).length, 260);
});

test("every base-4 row carries Decimal, Wave and Laegna blocks", async () => {
  const data = await loadDatabase("numbers");
  for (const chapter of data.chapters) {
    for (const row of chapter.numbers) {
      for (const block of ["Decimal", "Wave", "Laegna"]) {
        assert.ok(row[block], `missing ${block} at R=${chapter.R}`);
        assert.ok("Num" in row[block], `missing ${block}.Num at R=${chapter.R}`);
      }
    }
  }
});

/* ------------------------------------------------------------------------- */
/* 3. Decoder primitives (decoder.py parity)                                */
/* ------------------------------------------------------------------------- */

test("digit glyphs are I, O, A, E", () => {
  assert.deepEqual(DIGIT_LETTERS, ["I", "O", "A", "E"]);
  assert.equal(num2let(0), "I");
  assert.equal(num2let(3), "E");
});

test("Laegna positional value is base 4 plus one", () => {
  assert.equal(LaegnaValueBase4([0]), 1);
  assert.equal(LaegnaValueBase4([1, 1, 2]), 23);
  assert.equal(LaegnaValueBase4([3, 3]), 16);
});

test("Waveweaver digit permutation is stable", () => {
  assert.deepEqual(WaveweaverDigitsBase4([0, 1]), WaveweaverDigitsBase4([0, 1]));
  assert.equal(typeof WaveweaverValueBase4([1, 2]), "number");
});

test("countR enumerates base**R digit tuples", () => {
  assert.equal([...countR(1)].length, 4);
  assert.equal([...countR(2)].length, 16);
  assert.deepEqual([...countR(1)], [[0], [1], [2], [3]]);
});

test("hex and bin labels follow the canonical tables", () => {
  assert.equal(num2hex([0, 0]), "K");
  assert.equal(num2hex([3, 3]), "F");
  assert.equal(num2hex([0]), null); // odd length has no hex pair
  assert.equal(num2bin([0]), "OO");
  assert.equal(num2bin([1]), "OA");
  assert.equal(num2bin([2]), "AO");
  assert.equal(num2bin([3]), "AA");
});

test("infinity glyphs collapse for repeated digits", () => {
  // Canonical data (Examples/numbers.json, R = 1) stores Hex null for the
  // single glyph "W": a half pair has no hex label. From R = 2 the repeated
  // special glyph collapses to half as many glyphs.
  assert.equal(laegnaWaveHexLabel("W", 1), null);
  assert.equal(laegnaWaveHexLabel("WW", 2), "W");
  assert.equal(laegnaWaveHexLabel("WWWW", 4), "WW");
});

/* ------------------------------------------------------------------------- */
/* 4. Extension passes                                                       */
/* ------------------------------------------------------------------------- */

test("extension pipeline documents its passes in order", () => {
  const ids = extensionPipeline.map((pass) => pass.id);
  assert.deepEqual(ids, ["bounds", "float", "octave", "decimal-glyphs", "order"]);
  assert.equal(extensionPipeline[1].requires.includes("bounds"), true);
});

test("applyExtensions keeps the canonical file untouched", () => {
  const canonical = buildDatabase([1], 4);
  const snapshot = JSON.stringify(canonical);
  const extended = applyExtensions(canonical);
  assert.equal(JSON.stringify(canonical), snapshot, "input must not be mutated");
  assert.ok(extended.chapters[0].Bounds);
  assert.ok(extended.chapters[0].numbers[0].Float);
  assert.ok(extended.chapters[0].numbers[0].Octave);
});

test("Float percentages span -200% to 200% on the signed axis", async () => {
  const data = await loadDatabase("complete");
  const chapter = data.chapters[1];
  const first = chapter.numbers[0].Float;
  const last = chapter.numbers[chapter.numbers.length - 1].Float;
  assert.equal(first.Signed.Percents, "-200.0%");
  assert.equal(last.Signed.Percents, "200.0%");
  assert.equal(first.Num, "0%");
  assert.equal(last.Num, "100%");
});

test("Octave zeroes are separated into distinct positions", async () => {
  const data = await loadDatabase("complete");
  const chapter = data.chapters[1];
  const minusZero = chapter.numbers.find((row) => row.Decimal.Signed === "-0");
  const plusZero = chapter.numbers.find((row) => row.Decimal.Signed === "+0");
  assert.ok(minusZero && plusZero, "both zero rows must exist");
  assert.notEqual(minusZero.Octave.Lower.D, plusZero.Octave.Lower.D);
});

test("mergeDatabases concatenates chapters in order", () => {
  const a = buildTinyBinaryDatabase();
  const b = buildDatabase([1], 4);
  const merged = mergeDatabases([a, b], { version: 1, description: "merged" });
  assert.deepEqual(
    merged.chapters.map((chapter) => chapter.R),
    [0.5, 1]
  );
  assert.equal(merged.chapters[0].special, "binary");
  assert.equal(merged.meta.description, "merged");
});

/* ------------------------------------------------------------------------- */
/* 5. Non-base-4 databases remain loadable                                   */
/* ------------------------------------------------------------------------- */

test("lanes.json loads and reports its format and axes", async () => {
  const lanes = await loadDatabase("lanes");
  assert.ok(lanes.format, "lanes.json must declare a format");
  assert.ok(lanes.axes, "lanes.json must declare axes");
  assert.equal(typeof lanes.R, "object");
});

test("octaves.json loads with its own base", async () => {
  const octaves = await loadDatabase("octaves");
  assert.ok(Array.isArray(octaves.chapters));
  assert.ok(octaves.chapters.length > 0);
});

/* ------------------------------------------------------------------------- */
/* 6. Operators (RanksAndOperators/Operators.md)                             */
/*                                                                            */
/* The author's Operators.md states that the four operators I, O, A, E *are*  */
/* the numbers -2, -1, +1, +2. These tests pin that claim to canonical lane   */
/* data, so documentation and database cannot drift apart.                    */
/* ------------------------------------------------------------------------- */

test("the four etalon operators are exactly the base-4 digit glyphs", async () => {
  const lanes = await loadDatabase("lanes");
  assert.deepEqual(Object.keys(lanes.R["1"]).sort(), [...DIGIT_LETTERS].sort());
});

test("operators carry the documented values I=-2, O=-1, A=+1, E=+2", async () => {
  const lanes = await loadDatabase("lanes");
  const expected = { I: -2, O: -1, A: 1, E: 2 };
  for (const [glyph, value] of Object.entries(expected)) {
    assert.equal(lanes.axes.SignedTen[glyph], value, `SignedTen ${glyph}`);
    assert.equal(lanes.axes.SignedDec[glyph], value, `SignedDec ${glyph}`);
  }
});

test("unsigned axes order the operators I, O, A, E as 1, 2, 3, 4", async () => {
  const lanes = await loadDatabase("lanes");
  assert.deepEqual(
    DIGIT_LETTERS.map((glyph) => lanes.axes.UnSignedTen[glyph]),
    [1, 2, 3, 4]
  );
  assert.deepEqual(
    DIGIT_LETTERS.map((glyph) => lanes.axes.UnSignedDec[glyph]),
    [1, 2, 3, 4]
  );
});

test("R = 1 lane rows agree with the signed axes they cite", async () => {
  const lanes = await loadDatabase("lanes");
  for (const [glyph, steps] of Object.entries(lanes.R["1"])) {
    const row = steps["1"];
    assert.equal(row.Ten.Signed.Y, lanes.axes.SignedTen[glyph], `Ten.Signed ${glyph}`);
    assert.equal(row.Dec.Signed.Y, lanes.axes.SignedDec[glyph], `Dec.Signed ${glyph}`);
    // Each row records where its value came from; the citation must name the
    // axis entry for this glyph, so the row and the axis cannot drift apart.
    assert.equal(row.Ten.Signed.SrcY, `Axes.SignedTen["1"]["${glyph}"]`, `Ten provenance ${glyph}`);
    assert.equal(row.Dec.Signed.SrcY, `Axes.SignedDec["1"]["${glyph}"]`, `Dec provenance ${glyph}`);
    // At R = 1 the signed magnitude column is 2 for every operator.
    assert.equal(row.Ten.Signed.X, 2, `Ten signed magnitude ${glyph}`);
  }
});

test("MathScript toJson has the canonical meta shape", () => {
  const script = new MathScript([1, 2], 4);
  const json = script.toJson();
  assert.equal(json.meta.version, 1);
  assert.equal(json.chapters.length, 2);
  assert.deepEqual(Object.keys(json.chapters[0]), ["R", "base", "numbers"]);
});

// ---------------------------------------------------------------------------
// JSON data-file inventory: every JSON file in the repository, not only the
// canonical number databases. See LaeGOS-Skydrive/DataCore/DataFiles.md.
// ---------------------------------------------------------------------------

test("every JSON file in the repository parses, apart from documented relaxed files", async () => {
  const report = await validateDataFiles();
  assert.deepEqual(report.invalid, [], "files that do not parse");
  assert.equal(report.ok, true);
  assert.equal(report.checked, report.files.length);
  assert.equal(report.relaxedCount, 1, "exactly one relaxed file is expected");
  assert.equal(report.relaxed[0].path, "LaeGOS-Skydrive/DataRfx/draft.json");
  assert.ok(report.relaxed[0].note.length > 0, "the relaxed file carries a reason");
});

test("the canonical number databases appear in the inventory as canonical", async () => {
  const report = await validateDataFiles();
  const canonical = report.files.filter((f) => f.kind === "canonical").map((f) => f.path);
  for (const file of [
    "numbers.json",
    "numbers.bin.json",
    "complete.json",
    "lanes.json",
    "octaves.json",
    "animation.json",
  ]) {
    assert.ok(
      canonical.includes(`LaeGOS-Skydrive/Examples/${file}`),
      `${file} is inventoried as canonical`,
    );
  }
  assert.ok(report.byKind.manifest >= 3, "manifests are counted separately from data");
  assert.ok(report.byKind["color-coding"] >= 2, "colour-coding datasets are classified");
  assert.ok(report.byKind.rfx >= 5, "DataRfx datasets are classified");
});

test("colour-coding datasets keep their title/sections/groups/items shape", async () => {
  for (const name of ["colors", "shapes"]) {
    const data = await loadDataset(name);
    assert.equal(typeof data.title, "string", `${name}.title`);
    assert.ok(Array.isArray(data.sections) && data.sections.length > 0, `${name}.sections`);
    for (const section of data.sections) {
      assert.equal(typeof section.title, "string", `${name} section title`);
      assert.ok(Array.isArray(section.groups), `${name} / ${section.title} groups`);
      for (const group of section.groups) {
        assert.ok(Array.isArray(group.items), `${name} / ${group.title} items`);
        for (const item of group.items) {
          assert.equal(typeof item.symbol, "string", `${name} item symbol`);
        }
      }
    }
  }
});

test("reference datasets expose the section keys the docs list", async () => {
  const laegna = await loadDataset("laegna");
  assert.equal(laegna.schema.version, "1.0");
  assert.ok("laegnaBaseAlphabet" in laegna);
  assert.ok("laegnaNumberSystems" in laegna);
  assert.ok("laegnaOperators" in laegna);
  assert.ok("iching" in laegna);

  const physecs = await loadDataset("physecs");
  assert.ok("laegnaPhysicalAlphabet" in physecs);

  const lacustics = await loadDataset("lacustics");
  assert.ok("laegnaNotes" in lacustics);

  const laebuddhism = await loadDataset("laebuddhism");
  assert.ok("laegnaBuddhism" in laebuddhism);
});

test("the relaxed dataset is refused by the loader with a readable reason", async () => {
  await assert.rejects(() => loadDataset("rfx-draft"), /relaxed format/);
  await assert.rejects(() => loadDataset("nope"), /Unknown dataset/);
});

test("listDatasets covers every reference dataset with its path", () => {
  const list = listDatasets();
  assert.equal(list.length, 7);
  for (const entry of list) {
    assert.match(
      entry.path,
      /^LaeGOS-Skydrive\/(ColorCoding|DataRfx)\/[\w.-]+\.json$/,
      `${entry.name} path`,
    );
    assert.ok(["color-coding", "rfx"].includes(entry.kind), `${entry.name} kind`);
  }
  assert.equal(list.filter((entry) => entry.relaxed).length, 1);
});
