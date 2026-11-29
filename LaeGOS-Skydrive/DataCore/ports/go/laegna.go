// Package laegna is the Go port of DataCore/src/decoder.js.
//
// It reproduces the canonical number space exactly: the same digits, the same
// two orderings, the same glyphs, the same rows. It is not a reimplementation
// from the description in the docs — it is a port of the JavaScript module,
// which is itself a port of the hand-written Examples/decoder.py.
//
// The compatibility contract is enforced by laegna_test.go, which compares this
// package against
//   - ports/vectors/digits.tsv and ports/vectors/chapters.tsv (generated from
//     the Python reference by ports/vectors/generate_vectors.py), and
//   - Examples/numbers.json, the canonical database itself.
//
// Nothing here may be "improved" without regenerating the canonical databases,
// because the databases are the specification.
package laegna

import (
	"math"
	"strconv"
	"strings"
)

// DigitLetters are the glyphs for the digits 0..3. The order is fixed: I=0, O=1, A=2, E=3.
var DigitLetters = [4]string{"I", "O", "A", "E"}

// HexTable collapses two Laegna digits (row, column) into one hex glyph.
var HexTable = [4][4]string{
	{"K", "J", "I", "L"},
	{"Q", "P", "O", "P"},
	{"C", "B", "A", "B"},
	{"G", "F", "E", "F"},
}

// BinTable expands one Laegna digit into two binary glyphs: 0=>OO 1=>OA 2=>AO 3=>AA.
var BinTable = [4][2]string{
	{"O", "O"},
	{"O", "A"},
	{"A", "O"},
	{"A", "A"},
}

// SpecialGlyphs are the glyphs used for the four special rows.
const SpecialGlyphs = "WVU\u2229"

// Column is one of the three columns of a row: Decimal, Wave or Laegna.
// HasHex / HasBin report whether the canonical file carries a value there or
// null (an odd radius has no hex label; a non-whole decimal has no labels).
type Column struct {
	Num    string
	Signed string // only the Decimal column carries a sign label
	Digits []int
	Hex    string
	HasHex bool
	Bin    string
	HasBin bool
}

// Row is one line of the canonical database.
type Row struct {
	Decimal Column
	Wave    Column
	Laegna  Column
}

// LaegnaValueBase4 returns the 1-based positional value of a digit list.
//
//	LaegnaValueBase4([]int{0})    == 1
//	LaegnaValueBase4([]int{1, 0}) == 5
func LaegnaValueBase4(digits []int) int {
	mult := int(math.Pow(4, float64(len(digits)-1)))
	value := 0
	for _, digit := range digits {
		value += digit * mult
		mult /= 4
	}
	return value + 1
}

// WaveweaverDigitsBase4 permutes a digit list into Waveweaver order.
//
// The rule looks at the PREVIOUS digit of the input: when it is 1 or 2 the
// current digit is first swapped 1<->2 and then mapped 0->1, 1->0, 2->3, 3->2.
// The second step sees the already-swapped digit, exactly as in the reference.
func WaveweaverDigitsBase4(digitsIn []int) []int {
	out := make([]int, 0, len(digitsIn))
	for i, digit := range digitsIn {
		if i > 0 {
			prev := digitsIn[i-1]
			if prev == 1 || prev == 2 {
				switch digit {
				case 1:
					digit = 2
				case 2:
					digit = 1
				}
				switch digit {
				case 0:
					digit = 1
				case 1:
					digit = 0
				case 2:
					digit = 3
				case 3:
					digit = 2
				}
			}
		}
		out = append(out, digit)
	}
	return out
}

// WaveweaverValueBase4 returns the 1-based position of a digit list in Wave order.
func WaveweaverValueBase4(digits []int) int {
	mult := int(math.Pow(4, float64(len(digits)-1)))
	value := 0
	for i, digit := range digits {
		if i > 0 {
			prev := digits[i-1]
			if prev == 1 || prev == 2 {
				switch digit {
				case 1:
					digit = 2
				case 2:
					digit = 1
				}
				switch digit {
				case 0:
					digit = 1
				case 1:
					digit = 0
				case 2:
					digit = 3
				case 3:
					digit = 2
				}
			}
		}
		value += digit * mult
		mult /= 4
	}
	return value + 1
}

// Num2Let renders a digit list as glyphs: [0,1,2,3] => "IOAE".
func Num2Let(digits []int) string {
	var b strings.Builder
	for _, digit := range digits {
		b.WriteString(DigitLetters[digit])
	}
	return b.String()
}

// Num2Hex collapses a digit list into hex glyphs, two digits per glyph.
// ok is false when the length is odd, which is how the canonical file stores
// "no hex label" (null).
func Num2Hex(digits []int) (string, bool) {
	if len(digits)%2 != 0 {
		return "", false
	}
	var b strings.Builder
	for i := 0; i < len(digits); i += 2 {
		b.WriteString(HexTable[digits[i]][digits[i+1]])
	}
	return b.String(), true
}

// Num2Bin expands a digit list into the O/A binary alphabet, two glyphs per digit.
func Num2Bin(digits []int) string {
	var b strings.Builder
	for _, digit := range digits {
		b.WriteString(BinTable[digit][0])
		b.WriteString(BinTable[digit][1])
	}
	return b.String()
}

// ExtremeBin is the binary label of a special row: the glyph simply doubles.
func ExtremeBin(label string) string { return label + label }

// CountR enumerates every digit list of the given length, most significant first.
func CountR(length int) [][]int {
	if length < 1 {
		length = 1
	}
	out := make([][]int, 0, 1<<(2*length))
	var walk func(prefix []int, remaining int)
	walk = func(prefix []int, remaining int) {
		if remaining == 0 {
			digits := make([]int, len(prefix))
			copy(digits, prefix)
			out = append(out, digits)
			return
		}
		for digit := 0; digit < 4; digit++ {
			walk(append(prefix, digit), remaining-1)
		}
	}
	walk(nil, length)
	return out
}

// LaegnaWaveHexLabel returns the hex label of a Wave/Laegna glyph string.
//
// Rules, in order: an even run of one repeated special glyph collapses to half
// as many glyphs; an odd radius has no label; otherwise the glyphs are read as
// digits and paired through Num2Hex.
func LaegnaWaveHexLabel(numStr string, R int) (string, bool) {
	runes := []rune(numStr)
	if len(runes) > 0 {
		allSame := true
		for _, r := range runes {
			if r != runes[0] {
				allSame = false
				break
			}
		}
		if allSame && strings.ContainsRune(SpecialGlyphs, runes[0]) && len(runes)%2 == 0 {
			return strings.Repeat(string(runes[0]), len(runes)/2), true
		}
	}
	if R%2 != 0 {
		return "", false
	}
	digits := make([]int, 0, len(runes))
	for _, r := range runes {
		switch r {
		case 'I':
			digits = append(digits, 0)
		case 'O':
			digits = append(digits, 1)
		case 'A':
			digits = append(digits, 2)
		case 'E':
			digits = append(digits, 3)
		}
	}
	if len(digits)%2 != 0 {
		return "", false
	}
	return Num2Hex(digits)
}

// DecimalHexLabel returns the uppercase hex label of a whole decimal value.
// ok is false for anything that is not a whole number ("2inf", "1.5").
func DecimalHexLabel(decimalNum string) (string, bool) {
	value, ok := wholeNumber(decimalNum)
	if !ok {
		return "", false
	}
	if value < 0 {
		return "-" + strings.ToUpper(strconv.FormatInt(-value, 16)), true
	}
	return strings.ToUpper(strconv.FormatInt(value, 16)), true
}

// DecimalBinLabel returns the binary label of a whole decimal value.
func DecimalBinLabel(decimalNum string) (string, bool) {
	value, ok := wholeNumber(decimalNum)
	if !ok {
		return "", false
	}
	if value < 0 {
		return "-" + strconv.FormatInt(-value, 2), true
	}
	return strconv.FormatInt(value, 2), true
}

func wholeNumber(decimalNum string) (int64, bool) {
	trimmed := strings.TrimSpace(decimalNum)
	if trimmed == "" {
		return 0, false
	}
	value, err := strconv.ParseInt(trimmed, 10, 64)
	if err != nil {
		return 0, false
	}
	return value, true
}

// formatDecimal renders a decimal value the way Python's str() does for the two
// values that appear in the zero rows (8.5, 2.5, 1.5, 0.5).
func formatDecimal(value float64) string {
	return strconv.FormatFloat(value, 'g', -1, 64)
}

// NumberList builds one complete number space of radius R: 4**R + 4 rows.
func NumberList(R int) []Row {
	length := R
	if length < 1 {
		length = 1
	}
	total := 1 << (2 * length) // 4**length
	full := make([]Row, total)

	for _, digits := range CountR(length) {
		glyphs := Num2Let(digits)
		waveIndex := WaveweaverValueBase4(digits) - 1
		laegnaIndex := LaegnaValueBase4(digits) - 1
		copied := append([]int(nil), digits...)
		full[waveIndex].Wave = Column{Num: glyphs, Digits: copied}
		full[laegnaIndex].Laegna = Column{Num: glyphs, Digits: append([]int(nil), digits...)}
	}

	rows := make([]Row, 0, total+4)

	// Negative infinity.
	wInf := strings.Repeat("W", length)
	rows = append(rows, specialRow(wInf, "0", "-inf", R))

	half := total / 2
	const signedOffset = 8 // fixed by the canonical script: 4**2 / 2

	for index := 0; index < half; index++ {
		decimal := strconv.Itoa(index + 1)
		row := full[index]
		row.Decimal = decimalColumn(decimal, strconv.Itoa(index-signedOffset))
		finish(&row, R)
		rows = append(rows, row)
	}

	midValue := formatDecimal(float64(half) + 0.5)
	rows = append(rows, specialRow(strings.Repeat("V", length), midValue, "-0", R))
	rows = append(rows, specialRow(strings.Repeat("U", length), midValue, "+0", R))

	for index := 0; index < half; index++ {
		base := index + half
		decimal := strconv.Itoa(base + 1)
		row := full[base]
		row.Decimal = decimalColumn(decimal, "+"+strconv.Itoa(index+1))
		finish(&row, R)
		rows = append(rows, row)
	}

	// Positive infinity.
	infGlyph := strings.Repeat("\u2229", length)
	rows = append(rows, specialRow(infGlyph, "2inf", "+inf", R))

	return rows
}

// specialRow builds one of the four boundary rows.
func specialRow(glyph, decimalNum, signed string, R int) Row {
	decimal := decimalColumn(decimalNum, signed)
	hex, hasHex := LaegnaWaveHexLabel(glyph, R)
	bin := ExtremeBin(glyph)
	column := Column{Num: glyph, Hex: hex, HasHex: hasHex, Bin: bin, HasBin: true}
	return Row{Decimal: decimal, Wave: column, Laegna: column}
}

// decimalColumn fills the Decimal column of a row.
func decimalColumn(num, signed string) Column {
	hex, hasHex := DecimalHexLabel(num)
	bin, hasBin := DecimalBinLabel(num)
	return Column{Num: num, Signed: signed, Hex: hex, HasHex: hasHex, Bin: bin, HasBin: hasBin}
}

// finish fills the Hex and Bin cells of the Wave and Laegna columns.
func finish(row *Row, R int) {
	for _, column := range []*Column{&row.Wave, &row.Laegna} {
		hex, hasHex := LaegnaWaveHexLabel(column.Num, R)
		column.Hex = hex
		column.HasHex = hasHex
		column.Bin = Num2Bin(column.Digits)
		column.HasBin = true
	}
}
