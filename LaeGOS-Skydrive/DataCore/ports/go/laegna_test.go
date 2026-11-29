// Unit tests for the Go port.
//
// Three independent checks, in increasing strength:
//
//  1. TestDigitVectors    — the digit functions against ports/vectors/digits.tsv
//     (exhaustive for length 1..3, generated from the Python reference).
//  2. TestChapterVectors  — whole chapters R=1 and R=2 against
//     ports/vectors/chapters.tsv.
//  3. TestCanonicalDatabase — every row of every chapter of
//     Examples/numbers.json, the canonical database itself.
//
// If the vectors and the canonical database ever disagree, the canonical
// database wins: it is the specification.
package laegna

import (
	"encoding/json"
	"os"
	"strconv"
	"strings"
	"testing"
)

// readTSV returns the data rows of a tab-separated vector file. Lines starting
// with '#' are the header and are skipped; "-" means null.
func readTSV(t *testing.T, path string) [][]string {
	t.Helper()
	raw, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("cannot read vectors %s: %v", path, err)
	}
	var rows [][]string
	for _, line := range strings.Split(string(raw), "\n") {
		line = strings.TrimSuffix(line, "\r")
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		rows = append(rows, strings.Split(line, "\t"))
	}
	if len(rows) == 0 {
		t.Fatalf("vector file %s has no data rows", path)
	}
	return rows
}

// parseDigits turns "0,1,2" into []int{0,1,2}.
func parseDigits(t *testing.T, cell string) []int {
	t.Helper()
	if cell == "" {
		return nil
	}
	parts := strings.Split(cell, ",")
	digits := make([]int, 0, len(parts))
	for _, part := range parts {
		value, err := strconv.Atoi(part)
		if err != nil {
			t.Fatalf("bad digit cell %q: %v", cell, err)
		}
		digits = append(digits, value)
	}
	return digits
}

// nullable turns a TSV cell into (value, hasValue).
func nullable(cell string) (string, bool) {
	if cell == "-" {
		return "", false
	}
	return cell, true
}

func TestDigitVectors(t *testing.T) {
	rows := readTSV(t, "../vectors/digits.tsv")
	for _, row := range rows {
		if len(row) != 7 {
			t.Fatalf("digits.tsv row has %d cells, want 7: %q", len(row), row)
		}
		digits := parseDigits(t, row[0])
		wave := WaveweaverDigitsBase4(digits)

		if got, want := strconv.Itoa(LaegnaValueBase4(digits)), row[1]; got != want {
			t.Errorf("LaegnaValueBase4(%v) = %s, want %s", digits, got, want)
		}

		waveCell := make([]string, len(wave))
		for i, digit := range wave {
			waveCell[i] = strconv.Itoa(digit)
		}
		if got, want := strings.Join(waveCell, ","), row[2]; got != want {
			t.Errorf("WaveweaverDigitsBase4(%v) = %s, want %s", digits, got, want)
		}

		if got, want := strconv.Itoa(WaveweaverValueBase4(digits)), row[3]; got != want {
			t.Errorf("WaveweaverValueBase4(%v) = %s, want %s", digits, got, want)
		}

		if got, want := Num2Let(digits), row[4]; got != want {
			t.Errorf("Num2Let(%v) = %s, want %s", digits, got, want)
		}

		hex, hasHex := Num2Hex(digits)
		wantHex, wantHasHex := nullable(row[5])
		if hasHex != wantHasHex || hex != wantHex {
			t.Errorf("Num2Hex(%v) = (%q,%v), want (%q,%v)", digits, hex, hasHex, wantHex, wantHasHex)
		}

		if got, want := Num2Bin(digits), row[6]; got != want {
			t.Errorf("Num2Bin(%v) = %s, want %s", digits, got, want)
		}
	}
}

func TestChapterVectors(t *testing.T) {
	rows := readTSV(t, "../vectors/chapters.tsv")
	built := map[int][]Row{}
	for _, row := range rows {
		if len(row) != 12 {
			t.Fatalf("chapters.tsv row has %d cells, want 12: %q", len(row), row)
		}
		R, err := strconv.Atoi(row[0])
		if err != nil {
			t.Fatalf("bad R cell %q: %v", row[0], err)
		}
		if _, ok := built[R]; !ok {
			built[R] = NumberList(R)
		}
		index, err := strconv.Atoi(row[1])
		if err != nil {
			t.Fatalf("bad row index %q: %v", row[1], err)
		}
		list := built[R]
		if index >= len(list) {
			t.Fatalf("R=%d has %d rows, vector wants index %d", R, len(list), index)
		}
		got := list[index]

		checkColumn(t, R, index, "Decimal", got.Decimal, row[2], row[3], row[4], row[5])
		checkColumn(t, R, index, "Wave", got.Wave, row[6], "", row[7], row[8])
		checkColumn(t, R, index, "Laegna", got.Laegna, row[9], "", row[10], row[11])
	}
	for _, R := range []int{1, 2} {
		if len(built[R]) == 0 {
			t.Fatalf("no vectors covered R=%d", R)
		}
	}
}

// checkColumn compares one column; signed is only used by the Decimal column,
// so the Wave and Laegna calls pass "" and skip the check.
func checkColumn(t *testing.T, R, index int, name string, got Column, num, signed, hex, bin string) {
	t.Helper()
	if got.Num != num {
		t.Errorf("R=%d row %d %s.Num = %q, want %q", R, index, name, got.Num, num)
	}
	if signed != "" && got.Signed != signed {
		t.Errorf("R=%d row %d %s.Signed = %q, want %q", R, index, name, got.Signed, signed)
	}
	wantHex, wantHasHex := nullable(hex)
	if got.HasHex != wantHasHex || (wantHasHex && got.Hex != wantHex) {
		t.Errorf("R=%d row %d %s.Hex = (%q,%v), want (%q,%v)", R, index, name, got.Hex, got.HasHex, wantHex, wantHasHex)
	}
	wantBin, wantHasBin := nullable(bin)
	if got.HasBin != wantHasBin || (wantHasBin && got.Bin != wantBin) {
		t.Errorf("R=%d row %d %s.Bin = (%q,%v), want (%q,%v)", R, index, name, got.Bin, got.HasBin, wantBin, wantHasBin)
	}
}

// --- canonical database -----------------------------------------------------

type jsonColumn struct {
	Num    json.RawMessage `json:"Num"`
	Signed string          `json:"Signed"`
	Hex    *string         `json:"Hex"`
	Bin    *string         `json:"Bin"`
	Digits []int           `json:"Digits"`
}

type jsonRow struct {
	Decimal jsonColumn `json:"Decimal"`
	Wave    jsonColumn `json:"Wave"`
	Laegna  jsonColumn `json:"Laegna"`
}

type jsonChapter struct {
	R       float64   `json:"R"`
	Base    int       `json:"base"`
	Numbers []jsonRow `json:"numbers"`
}

type jsonDatabase struct {
	Meta struct {
		Version int `json:"version"`
	} `json:"meta"`
	Chapters []jsonChapter `json:"chapters"`
}

// rawNum normalises a JSON cell that may be a string or a number: "0" stays
// "0", the number 1.5 becomes "1.5".
func rawNum(raw json.RawMessage) string {
	text := strings.TrimSpace(string(raw))
	if strings.HasPrefix(text, "\"") {
		var out string
		if err := json.Unmarshal(raw, &out); err == nil {
			return out
		}
	}
	return text
}

func TestCanonicalDatabase(t *testing.T) {
	const path = "../../../Examples/numbers.json"
	raw, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("cannot read canonical database %s: %v", path, err)
	}
	var db jsonDatabase
	if err := json.Unmarshal(raw, &db); err != nil {
		t.Fatalf("cannot parse %s: %v", path, err)
	}
	if db.Meta.Version != 1 {
		t.Fatalf("canonical meta.version = %d, want 1", db.Meta.Version)
	}
	if len(db.Chapters) == 0 {
		t.Fatal("canonical database has no chapters")
	}

	for _, chapter := range db.Chapters {
		R := int(chapter.R)
		if float64(R) != chapter.R {
			t.Fatalf("non-integer radius %v in canonical database", chapter.R)
		}
		if chapter.Base != 4 {
			t.Fatalf("chapter R=%d has base %d, want 4", R, chapter.Base)
		}
		got := NumberList(R)
		if len(got) != len(chapter.Numbers) {
			t.Fatalf("R=%d produced %d rows, canonical has %d", R, len(got), len(chapter.Numbers))
		}
		for index, want := range chapter.Numbers {
			compareRow(t, R, index, got[index], want)
		}
	}
}

func compareRow(t *testing.T, R, index int, got Row, want jsonRow) {
	t.Helper()
	compareColumn(t, R, index, "Decimal", got.Decimal, want.Decimal)
	compareColumn(t, R, index, "Wave", got.Wave, want.Wave)
	compareColumn(t, R, index, "Laegna", got.Laegna, want.Laegna)
}

func compareColumn(t *testing.T, R, index int, name string, got Column, want jsonColumn) {
	t.Helper()
	if wantNum := rawNum(want.Num); got.Num != wantNum {
		t.Errorf("R=%d row %d %s.Num = %q, canonical %q", R, index, name, got.Num, wantNum)
	}
	if name == "Decimal" && got.Signed != want.Signed {
		t.Errorf("R=%d row %d Decimal.Signed = %q, canonical %q", R, index, got.Signed, want.Signed)
	}
	switch {
	case want.Hex == nil && got.HasHex:
		t.Errorf("R=%d row %d %s.Hex = %q, canonical null", R, index, name, got.Hex)
	case want.Hex != nil && !got.HasHex:
		t.Errorf("R=%d row %d %s.Hex = null, canonical %q", R, index, name, *want.Hex)
	case want.Hex != nil && got.HasHex && got.Hex != *want.Hex:
		t.Errorf("R=%d row %d %s.Hex = %q, canonical %q", R, index, name, got.Hex, *want.Hex)
	}
	switch {
	case want.Bin == nil && got.HasBin:
		t.Errorf("R=%d row %d %s.Bin = %q, canonical null", R, index, name, got.Bin)
	case want.Bin != nil && !got.HasBin:
		t.Errorf("R=%d row %d %s.Bin = null, canonical %q", R, index, name, *want.Bin)
	case want.Bin != nil && got.HasBin && got.Bin != *want.Bin:
		t.Errorf("R=%d row %d %s.Bin = %q, canonical %q", R, index, name, got.Bin, *want.Bin)
	}
	if want.Digits != nil {
		if len(got.Digits) != len(want.Digits) {
			t.Errorf("R=%d row %d %s.Digits = %v, canonical %v", R, index, name, got.Digits, want.Digits)
			return
		}
		for i := range want.Digits {
			if got.Digits[i] != want.Digits[i] {
				t.Errorf("R=%d row %d %s.Digits = %v, canonical %v", R, index, name, got.Digits, want.Digits)
				return
			}
		}
	}
}
