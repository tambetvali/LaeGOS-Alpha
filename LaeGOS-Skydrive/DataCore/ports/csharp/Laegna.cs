// C# port of DataCore/src/decoder.js (which is itself a port of
// Examples/decoder.py). One file, no packages: it must compile with
// `dotnet run` and also with plain `mcs`/`csc` + `mono`, so it avoids modern
// language features on purpose.
//
// Compatibility is proven by the self-test at the bottom of this file, which
// compares this port against the shared golden vectors in
// DataCore/ports/vectors/ (generated from the Python reference by
// generate_vectors.py). The vectors, not this comment, define correctness.
//
// Build & run:
//   dotnet run --project Laegna.csproj          (dotnet SDK)
//   mcs Laegna.cs -out:Laegna.exe && mono Laegna.exe   (Mono)
//
// Exit code 0 means every vector matched; 1 means at least one mismatch.

using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;

namespace Laegna
{
    /// <summary>One column of a row: Decimal, Wave or Laegna.</summary>
    public struct Column
    {
        public string Num;
        public string Signed;   // only the Decimal column uses it
        public int[] Digits;
        public string Hex;
        public bool HasHex;
        public string Bin;
        public bool HasBin;
    }

    /// <summary>One line of the canonical database.</summary>
    public struct Row
    {
        public Column Decimal;
        public Column Wave;
        public Column Laegna;
    }

    public static class NumberSpace
    {
        public static readonly string[] DigitLetters = { "I", "O", "A", "E" };

        public static readonly string[][] HexTable =
        {
            new string[] { "K", "J", "I", "L" },
            new string[] { "Q", "P", "O", "P" },
            new string[] { "C", "B", "A", "B" },
            new string[] { "G", "F", "E", "F" }
        };

        public static readonly string[][] BinTable =
        {
            new string[] { "O", "O" },
            new string[] { "O", "A" },
            new string[] { "A", "O" },
            new string[] { "A", "A" }
        };

        public const string SpecialGlyphs = "WVU\u2229";

        /// <summary>1-based positional value of a digit list.</summary>
        public static int LaegnaValueBase4(int[] digits)
        {
            int mult = (int)Math.Pow(4, digits.Length - 1);
            int value = 0;
            for (int i = 0; i < digits.Length; i++)
            {
                value += digits[i] * mult;
                mult /= 4;
            }
            return value + 1;
        }

        /// <summary>
        /// The Waveweaver permutation: when the previous INPUT digit is 1 or 2,
        /// swap 1&lt;-&gt;2 and then map 0-&gt;1, 1-&gt;0, 2-&gt;3, 3-&gt;2. The second
        /// mapping sees the already-swapped digit, exactly as the reference does.
        /// </summary>
        private static int WaveDigit(int digit, int previous)
        {
            if (previous == 1 || previous == 2)
            {
                if (digit == 1) digit = 2;
                else if (digit == 2) digit = 1;

                if (digit == 0) digit = 1;
                else if (digit == 1) digit = 0;
                else if (digit == 2) digit = 3;
                else if (digit == 3) digit = 2;
            }
            return digit;
        }

        public static int[] WaveweaverDigitsBase4(int[] digitsIn)
        {
            int[] output = new int[digitsIn.Length];
            for (int i = 0; i < digitsIn.Length; i++)
            {
                output[i] = i == 0 ? digitsIn[i] : WaveDigit(digitsIn[i], digitsIn[i - 1]);
            }
            return output;
        }

        public static int WaveweaverValueBase4(int[] digits)
        {
            int mult = (int)Math.Pow(4, digits.Length - 1);
            int value = 0;
            for (int i = 0; i < digits.Length; i++)
            {
                int digit = i == 0 ? digits[i] : WaveDigit(digits[i], digits[i - 1]);
                value += digit * mult;
                mult /= 4;
            }
            return value + 1;
        }

        public static string Num2Let(int[] digits)
        {
            string output = "";
            for (int i = 0; i < digits.Length; i++)
            {
                output += DigitLetters[digits[i]];
            }
            return output;
        }

        /// <summary>Null (ok=false) for an odd digit count, as the canonical file does.</summary>
        public static string Num2Hex(int[] digits, out bool ok)
        {
            if (digits.Length % 2 != 0)
            {
                ok = false;
                return null;
            }
            string output = "";
            for (int i = 0; i < digits.Length; i += 2)
            {
                output += HexTable[digits[i]][digits[i + 1]];
            }
            ok = true;
            return output;
        }

        public static string Num2Bin(int[] digits)
        {
            string output = "";
            for (int i = 0; i < digits.Length; i++)
            {
                output += BinTable[digits[i]][0] + BinTable[digits[i]][1];
            }
            return output;
        }

        /// <summary>The binary label of a special row: the glyph simply doubles.</summary>
        public static string ExtremeBin(string label)
        {
            return label + label;
        }

        /// <summary>Every digit list of the given length, most significant digit first.</summary>
        public static List<int[]> CountR(int length)
        {
            if (length < 1) length = 1;
            List<int[]> result = new List<int[]>();
            Walk(result, new List<int>(), length);
            return result;
        }

        private static void Walk(List<int[]> result, List<int> prefix, int remaining)
        {
            if (remaining == 0)
            {
                result.Add(prefix.ToArray());
                return;
            }
            for (int digit = 0; digit < 4; digit++)
            {
                prefix.Add(digit);
                Walk(result, prefix, remaining - 1);
                prefix.RemoveAt(prefix.Count - 1);
            }
        }

        /// <summary>
        /// Hex label of a Wave/Laegna glyph string: an even run of one repeated
        /// special glyph collapses to half as many glyphs, an odd radius has no
        /// label, otherwise the glyphs are paired through Num2Hex.
        /// </summary>
        public static string LaegnaWaveHexLabel(string numStr, int R, out bool ok)
        {
            if (numStr.Length > 0 && IsSpecialRun(numStr))
            {
                ok = true;
                return new string(numStr[0], numStr.Length / 2);
            }
            if (R % 2 != 0)
            {
                ok = false;
                return null;
            }
            List<int> digits = new List<int>();
            for (int i = 0; i < numStr.Length; i++)
            {
                char glyph = numStr[i];
                if (glyph == 'I') digits.Add(0);
                else if (glyph == 'O') digits.Add(1);
                else if (glyph == 'A') digits.Add(2);
                else if (glyph == 'E') digits.Add(3);
                else
                {
                    ok = false;
                    return null;
                }
            }
            if (digits.Count % 2 != 0)
            {
                ok = false;
                return null;
            }
            return Num2Hex(digits.ToArray(), out ok);
        }

        private static bool IsSpecialRun(string numStr)
        {
            if (numStr.Length % 2 != 0) return false;
            if (SpecialGlyphs.IndexOf(numStr[0]) < 0) return false;
            for (int i = 1; i < numStr.Length; i++)
            {
                if (numStr[i] != numStr[0]) return false;
            }
            return true;
        }

        public static string DecimalHexLabel(string decimalNum, out bool ok)
        {
            long value;
            if (!TryWhole(decimalNum, out value))
            {
                ok = false;
                return null;
            }
            ok = true;
            return value < 0 ? "-" + (-value).ToString("X", CultureInfo.InvariantCulture)
                             : value.ToString("X", CultureInfo.InvariantCulture);
        }

        public static string DecimalBinLabel(string decimalNum, out bool ok)
        {
            long value;
            if (!TryWhole(decimalNum, out value))
            {
                ok = false;
                return null;
            }
            ok = true;
            return value < 0 ? "-" + ToBinary(-value) : ToBinary(value);
        }

        private static string ToBinary(long value)
        {
            if (value == 0) return "0";
            string output = "";
            while (value > 0)
            {
                output = (value % 2 == 0 ? "0" : "1") + output;
                value /= 2;
            }
            return output;
        }

        private static bool TryWhole(string text, out long value)
        {
            value = 0;
            if (text == null) return false;
            string trimmed = text.Trim();
            if (trimmed.Length == 0) return false;
            return long.TryParse(trimmed, NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture, out value);
        }

        /// <summary>One complete number space of radius R: 4**R + 4 rows.</summary>
        public static List<Row> NumberList(int R)
        {
            int length = R < 1 ? 1 : R;
            int total = 1 << (2 * length);
            Row[] full = new Row[total];

            foreach (int[] digits in CountR(length))
            {
                string glyphs = Num2Let(digits);
                int waveIndex = WaveweaverValueBase4(digits) - 1;
                int laegnaIndex = LaegnaValueBase4(digits) - 1;

                Column wave = new Column();
                wave.Num = glyphs;
                wave.Digits = (int[])digits.Clone();
                full[waveIndex].Wave = wave;

                Column laegna = new Column();
                laegna.Num = glyphs;
                laegna.Digits = (int[])digits.Clone();
                full[laegnaIndex].Laegna = laegna;
            }

            List<Row> rows = new List<Row>();
            int half = total / 2;
            const int signedOffset = 8; // fixed by the canonical script: 4**2 / 2

            rows.Add(SpecialRow(Repeat('W', length), "0", "-inf", R));

            for (int index = 0; index < half; index++)
            {
                Row row = full[index];
                row.Decimal = DecimalColumn((index + 1).ToString(CultureInfo.InvariantCulture),
                                            (index - signedOffset).ToString(CultureInfo.InvariantCulture));
                Finish(ref row, R);
                rows.Add(row);
            }

            string midValue = (half + 0.5).ToString(CultureInfo.InvariantCulture);
            rows.Add(SpecialRow(Repeat('V', length), midValue, "-0", R));
            rows.Add(SpecialRow(Repeat('U', length), midValue, "+0", R));

            for (int index = 0; index < half; index++)
            {
                int baseIndex = index + half;
                Row row = full[baseIndex];
                row.Decimal = DecimalColumn((baseIndex + 1).ToString(CultureInfo.InvariantCulture),
                                            "+" + (index + 1).ToString(CultureInfo.InvariantCulture));
                Finish(ref row, R);
                rows.Add(row);
            }

            rows.Add(SpecialRow(Repeat('\u2229', length), "2inf", "+inf", R));
            return rows;
        }

        private static string Repeat(char glyph, int count)
        {
            return new string(glyph, count);
        }

        private static Row SpecialRow(string glyph, string decimalNum, string signed, int R)
        {
            Row row = new Row();
            row.Decimal = DecimalColumn(decimalNum, signed);

            Column column = new Column();
            column.Num = glyph;
            bool hasHex;
            column.Hex = LaegnaWaveHexLabel(glyph, R, out hasHex);
            column.HasHex = hasHex;
            column.Bin = ExtremeBin(glyph);
            column.HasBin = true;

            row.Wave = column;
            row.Laegna = column;
            return row;
        }

        private static Column DecimalColumn(string num, string signed)
        {
            Column column = new Column();
            column.Num = num;
            column.Signed = signed;
            bool hasHex;
            column.Hex = DecimalHexLabel(num, out hasHex);
            column.HasHex = hasHex;
            bool hasBin;
            column.Bin = DecimalBinLabel(num, out hasBin);
            column.HasBin = hasBin;
            return column;
        }

        private static void Finish(ref Row row, int R)
        {
            FinishColumn(ref row.Wave, R);
            FinishColumn(ref row.Laegna, R);
        }

        private static void FinishColumn(ref Column column, int R)
        {
            bool hasHex;
            column.Hex = LaegnaWaveHexLabel(column.Num, R, out hasHex);
            column.HasHex = hasHex;
            column.Bin = Num2Bin(column.Digits);
            column.HasBin = true;
        }
    }

    /// <summary>Self-test: compares this port against the shared golden vectors.</summary>
    public static class PortTests
    {
        private static int failures;
        private static int checks;

        public static int Main(string[] args)
        {
            Console.WriteLine("Laegna C# port — equivalence self-test");
            try
            {
                TestDigits();
                TestChapters();
            }
            catch (Exception error)
            {
                Console.WriteLine("ERROR " + error.Message);
                return 1;
            }
            Console.WriteLine(checks + " checks, " + failures + " failures");
            return failures == 0 ? 0 : 1;
        }

        private static string[] ReadVectorLines(string fileName)
        {
            string[] prefixes = { "../vectors/", "../../vectors/", "vectors/", "DataCore/ports/vectors/" };
            foreach (string prefix in prefixes)
            {
                string path = Path.Combine(prefix, fileName);
                if (File.Exists(path)) return File.ReadAllLines(path);
            }
            throw new FileNotFoundException("cannot find " + fileName + " (looked in ../vectors, ../../vectors, vectors)");
        }

        private static List<string[]> ReadRows(string fileName)
        {
            List<string[]> rows = new List<string[]>();
            foreach (string line in ReadVectorLines(fileName))
            {
                string trimmed = line.TrimEnd('\r');
                if (trimmed.Length == 0 || trimmed[0] == '#') continue;
                rows.Add(trimmed.Split('\t'));
            }
            if (rows.Count == 0) throw new InvalidDataException(fileName + " has no data rows");
            return rows;
        }

        private static int[] ParseDigits(string cell)
        {
            if (cell.Length == 0) return new int[0];
            string[] parts = cell.Split(',');
            int[] digits = new int[parts.Length];
            for (int i = 0; i < parts.Length; i++)
            {
                digits[i] = int.Parse(parts[i], CultureInfo.InvariantCulture);
            }
            return digits;
        }

        private static void Expect(string context, string actual, string expected)
        {
            checks++;
            if (actual != expected)
            {
                failures++;
                Console.WriteLine("FAIL " + context + ": got '" + (actual == null ? "null" : actual) +
                                  "', want '" + (expected == null ? "null" : expected) + "'");
            }
        }

        private static string Nullable(string cell)
        {
            return cell == "-" ? null : cell;
        }

        private static void TestDigits()
        {
            foreach (string[] row in ReadRows("digits.tsv"))
            {
                if (row.Length != 7) throw new InvalidDataException("digits.tsv row has " + row.Length + " cells, want 7");
                int[] digits = ParseDigits(row[0]);
                string label = "digits " + row[0];

                Expect(label + " LaegnaValueBase4",
                       NumberSpace.LaegnaValueBase4(digits).ToString(CultureInfo.InvariantCulture), row[1]);

                int[] wave = NumberSpace.WaveweaverDigitsBase4(digits);
                string[] waveCells = new string[wave.Length];
                for (int i = 0; i < wave.Length; i++) waveCells[i] = wave[i].ToString(CultureInfo.InvariantCulture);
                Expect(label + " WaveweaverDigitsBase4", string.Join(",", waveCells), row[2]);

                Expect(label + " WaveweaverValueBase4",
                       NumberSpace.WaveweaverValueBase4(digits).ToString(CultureInfo.InvariantCulture), row[3]);
                Expect(label + " Num2Let", NumberSpace.Num2Let(digits), row[4]);

                bool hasHex;
                string hex = NumberSpace.Num2Hex(digits, out hasHex);
                Expect(label + " Num2Hex", hasHex ? hex : null, Nullable(row[5]));
                Expect(label + " Num2Bin", NumberSpace.Num2Bin(digits), row[6]);
            }
        }

        private static void TestChapters()
        {
            Dictionary<int, List<Row>> cache = new Dictionary<int, List<Row>>();
            foreach (string[] row in ReadRows("chapters.tsv"))
            {
                if (row.Length != 12) throw new InvalidDataException("chapters.tsv row has " + row.Length + " cells, want 12");
                int R = int.Parse(row[0], CultureInfo.InvariantCulture);
                int index = int.Parse(row[1], CultureInfo.InvariantCulture);
                if (!cache.ContainsKey(R)) cache[R] = NumberSpace.NumberList(R);
                List<Row> built = cache[R];
                if (index >= built.Count) throw new InvalidDataException("R=" + R + " has no row " + index);

                Row got = built[index];
                string label = "R=" + R + " row " + index;

                Expect(label + " Decimal.Num", got.Decimal.Num, row[2]);
                Expect(label + " Decimal.Signed", got.Decimal.Signed, row[3]);
                Expect(label + " Decimal.Hex", got.Decimal.HasHex ? got.Decimal.Hex : null, Nullable(row[4]));
                Expect(label + " Decimal.Bin", got.Decimal.HasBin ? got.Decimal.Bin : null, Nullable(row[5]));

                Expect(label + " Wave.Num", got.Wave.Num, row[6]);
                Expect(label + " Wave.Hex", got.Wave.HasHex ? got.Wave.Hex : null, Nullable(row[7]));
                Expect(label + " Wave.Bin", got.Wave.HasBin ? got.Wave.Bin : null, Nullable(row[8]));

                Expect(label + " Laegna.Num", got.Laegna.Num, row[9]);
                Expect(label + " Laegna.Hex", got.Laegna.HasHex ? got.Laegna.Hex : null, Nullable(row[10]));
                Expect(label + " Laegna.Bin", got.Laegna.HasBin ? got.Laegna.Bin : null, Nullable(row[11]));
            }
        }
    }
}
