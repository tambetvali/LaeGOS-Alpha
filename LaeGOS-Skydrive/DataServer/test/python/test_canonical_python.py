"""Canonical compatibility tests for the hand-written Python implementations.

The point of this suite is the question the project started from: *do the
original scripts actually reproduce the canonical number databases?* They were
written when only "these are base-4 numbers" was known, so the databases are the
specification and the scripts must be checked against them, not the other way
round.

What is asserted
----------------
1. ``decoder.numberlist(R)`` returns exactly the rows stored in
   ``Examples/numbers.json`` for every canonical chapter (R = 1..4).
2. ``decoder.MathScript().to_json()`` reproduces ``numbers.json`` as a whole,
   meta block included: this is the canonical generator of that file.
3. Decoder primitives (digit glyphs, positional values, hex/bin labels,
   enumeration) keep their documented behaviour.
4. ``Examples/numbers.bin.json`` is reproduced by the *tiny binary* variant:
   R = 0.5, base 2, a minimal export that keeps only the binary column.
5. Running ``extensions.py`` end to end regenerates ``numbers.json``,
   ``numbers.bin.json``, ``lanes.json``, ``octaves.json``, ``animation.json``
   and ``complete.json`` from scratch, and every produced file is equal to the
   canonical one that ships in the repository.

Run with:
    pytest LaeGOS-Skydrive/DataServer/test/python -q
"""

import json
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

# .../LaeGOS-Skydrive/DataServer/test/python/test_canonical_python.py
EXAMPLES = Path(__file__).resolve().parents[3] / "Examples"

sys.path.insert(0, str(EXAMPLES))

decoder = pytest.importorskip("decoder")
extensions = pytest.importorskip("extensions")


def load(name):
    """Load a canonical database from Examples/."""
    return json.loads((EXAMPLES / name).read_text(encoding="utf-8"))


# ---------------------------------------------------------------------------
# 1. numbers.json — the base-4 number space, chapter by chapter
# ---------------------------------------------------------------------------


def test_examples_folder_is_where_we_think_it_is():
    assert (EXAMPLES / "decoder.py").is_file()
    assert (EXAMPLES / "numbers.json").is_file()


def test_numberlist_matches_every_canonical_chapter():
    canon = load("numbers.json")
    assert [chapter["R"] for chapter in canon["chapters"]] == [1, 2, 3, 4]

    for chapter in canon["chapters"]:
        rows = decoder.numberlist(chapter["R"])
        assert rows == chapter["numbers"], f"numberlist({chapter['R']}) differs"


def test_canonical_chapter_row_counts():
    for chapter in load("numbers.json")["chapters"]:
        R = chapter["R"]
        # 4 ** R finite rows plus -inf, -0, +0, +inf.
        assert len(chapter["numbers"]) == 4 ** R + 4, f"R={R}"
        assert len(decoder.numberlist(R)) == 4 ** R + 4, f"R={R}"


def test_mathscript_reproduces_numbers_json_completely():
    """MathScript is the canonical generator of numbers.json."""
    assert decoder.MathScript().to_json() == load("numbers.json")


def test_negative_side_signed_offset_is_canonical():
    """The negative side is signed with the fixed offset 4**2/2 = 8."""
    rows = load("numbers.json")["chapters"][0]["numbers"]
    assert rows[1]["Decimal"]["Signed"] == "-8"
    assert rows[2]["Decimal"]["Signed"] == "-7"


def test_zero_rows_share_the_halfway_value():
    rows = load("numbers.json")["chapters"][0]["numbers"]
    zeros = [row for row in rows if row["Decimal"]["Signed"] in ("-0", "+0")]
    assert len(zeros) == 2
    assert zeros[0]["Decimal"]["Num"] == zeros[1]["Decimal"]["Num"] == 2.5


# ---------------------------------------------------------------------------
# 2. Decoder primitives
# ---------------------------------------------------------------------------


def test_digit_glyphs_and_positional_values():
    assert decoder.num2let([0, 1, 2, 3]) == "IOAE"
    assert decoder.LaegnaValueBase4([0]) == 1
    assert decoder.LaegnaValueBase4([1, 1, 2]) == 23
    assert decoder.LaegnaValueBase4([3, 3]) == 16


def test_hex_and_bin_labels():
    assert decoder.num2hex([0, 0]) == "K"
    assert decoder.num2hex([3, 3]) == "F"
    assert decoder.num2hex([0]) is None  # a half pair has no hex label
    assert decoder.num2bin([0]) == "OO"
    assert decoder.num2bin([1]) == "OA"
    assert decoder.num2bin([3]) == "AA"
    assert decoder.extreme_bin("W") == "WW"


def test_countr_enumerates_base_four_tuples():
    # countR is a generator in the canonical script, so materialise it first.
    assert list(decoder.countR(1)) == [[0], [1], [2], [3]]
    assert len(list(decoder.countR(1))) == 4
    assert len(list(decoder.countR(2))) == 16
    assert len(list(decoder.countR(3))) == 64


def test_waveweaver_and_laegna_columns_can_diverge():
    """Two different position functions fill Wave and Laegna, on purpose."""
    chapter = load("numbers.json")["chapters"][1]  # R = 2
    diverging = [
        row
        for row in chapter["numbers"]
        if "Num" in row["Wave"]
        and "Num" in row["Laegna"]
        and row["Wave"]["Num"] != row["Laegna"]["Num"]
    ]
    assert diverging, "R=2 must contain rows whose Wave and Laegna glyphs differ"


# ---------------------------------------------------------------------------
# 3. numbers.bin.json — the tiny binary database
# ---------------------------------------------------------------------------


def test_tiny_binary_database_shape():
    canon = load("numbers.bin.json")
    assert canon["meta"]["version"] == 1
    assert len(canon["chapters"]) == 1

    chapter = canon["chapters"][0]
    assert chapter["R"] == 0.5
    assert chapter["base"] == 2
    assert chapter["special"] == "binary"
    assert len(chapter["numbers"]) == 6  # 2 ** 1 finite rows + 4 specials


def test_tiny_binary_rows_keep_only_the_binary_column():
    """This file is a minimal export: Wave/Laegna carry a single Bin glyph."""
    rows = load("numbers.bin.json")["chapters"][0]["numbers"]
    glyphs = [row["Wave"]["Bin"] for row in rows]
    assert glyphs == ["W", "O", "V", "U", "A", "\u2229"]

    for row in rows:
        assert set(row["Wave"]) == {"Bin"}
        assert set(row["Laegna"]) == {"Bin"}
        assert row["Wave"] == row["Laegna"]


def test_tiny_binary_signed_axis_is_single_digit():
    rows = load("numbers.bin.json")["chapters"][0]["numbers"]
    assert [row["Decimal"]["Signed"] for row in rows] == [
        "-inf",
        "-1",
        "-0",
        "+0",
        "+1",
        "+inf",
    ]
    assert rows[2]["Decimal"]["Num"] == rows[3]["Decimal"]["Num"] == 1.5


# ---------------------------------------------------------------------------
# 4. extensions.py — the full canonical pipeline
# ---------------------------------------------------------------------------


CANONICAL_FILES = [
    "numbers.json",
    "numbers.bin.json",
    "lanes.json",
    "octaves.json",
    "animation.json",
    "complete.json",
]


@pytest.fixture(scope="module")
def regenerated(tmp_path_factory):
    """Run extensions.py in a scratch copy of Examples/ and return that folder."""
    work = tmp_path_factory.mktemp("laegna-extensions")
    for path in EXAMPLES.glob("*.py"):
        shutil.copy(path, work / path.name)
    for path in EXAMPLES.glob("*.json"):
        shutil.copy(path, work / path.name)

    result = subprocess.run(
        [sys.executable, "extensions.py"],
        cwd=work,
        capture_output=True,
        text=True,
    )
    assert result.returncode == 0, result.stderr
    return work


@pytest.mark.parametrize("name", CANONICAL_FILES)
def test_extensions_pipeline_reproduces_canonical_file(regenerated, name):
    produced = regenerated / name
    assert produced.is_file(), f"{name} was not written by extensions.py"
    assert json.loads(produced.read_text(encoding="utf-8")) == load(name), name


def test_extensions_pipeline_keeps_extension_metadata(regenerated):
    """complete.json must carry the extension blocks, not just the base rows."""
    complete = json.loads((regenerated / "complete.json").read_text(encoding="utf-8"))
    chapter = complete["chapters"][0]
    assert "Bounds" in chapter or any("Bounds" in key for key in chapter), chapter.keys()


# ---------------------------------------------------------------------------
# Every JSON file in the repository, not only the canonical number databases.
# Mirrors the JavaScript inventory in DataServer/src/datafiles.js.
# ---------------------------------------------------------------------------


def test_every_repository_json_parses():
    import json as _json
    from pathlib import Path as _Path

    repo = _Path(__file__).resolve().parents[4]
    relaxed = {"LaeGOS-Skydrive/DataRfx/draft.json"}
    invalid = []
    for path in sorted(repo.rglob("*.json")):
        if "node_modules" in path.parts or ".git" in path.parts:
            continue
        rel = path.relative_to(repo).as_posix()
        try:
            _json.loads(path.read_text(encoding="utf-8"))
        except Exception as exc:  # noqa: BLE001 - collect, do not raise
            if rel not in relaxed:
                invalid.append(f"{rel}: {exc}")
    assert invalid == [], f"invalid JSON files: {invalid}"


def test_canonical_databases_are_valid_json():
    import json as _json
    from pathlib import Path as _Path

    examples = _Path(__file__).resolve().parents[3] / "Examples"
    for name in [
        "numbers.json",
        "numbers.bin.json",
        "complete.json",
        "lanes.json",
        "octaves.json",
        "animation.json",
    ]:
        with open(examples / name, encoding="utf-8") as handle:
            _json.load(handle)
