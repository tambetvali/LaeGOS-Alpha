' laegna.bas — BASIC port of DataCore/src/decoder.js
'
' COMPILER / RUNTIME  (please read: plain QBasic/BWBasic will NOT run this file)
'   FreeBASIC 1.10+       fbc laegna.bas -x laegna     then ./laegna
'   QB64 Phoenix Edition  qb64 -x laegna.bas           then ./laegna
'
'   This file uses FUNCTION/SUB, user defined types (TYPE ... END TYPE) and
'   dynamic arrays. Those are FreeBASIC/QB64 features. The classic BASIC
'   interpreters some distributions ship (bwbasic, qbasic under dosemu) do not
'   support them and will reject this file; if that is all you have, use the Go
'   or C# port instead — every port is checked against the same vectors.
'
'   Run it from THIS folder, because it reads ../vectors/*.tsv:
'       cd LaeGOS-Skydrive/DataCore/ports/basic && ./laegna
'   Exit code 0 means every vector matched, 1 means at least one mismatch.
'
' WHAT THIS IS
'   The canonical Laegna/Waveweaver number space, ported to BASIC. The reference
'   implementation is Examples/decoder.py (hand-written, canonical);
'   DataCore/src/decoder.js is the JavaScript translation; this is the BASIC
'   translation of the same rules and must give identical results.
'
'   Compatibility is proven by the self-test at the bottom of this file, which
'   compares this port against ../vectors/digits.tsv and ../vectors/chapters.tsv.
'   Those files are generated from the Python reference by
'   ../vectors/generate_vectors.py, so they are canonical evidence, not this
'   port's own output. In them "-" means null: the databases store null where a
'   cell has no value (an odd radius has no hex label, a fractional decimal has
'   no whole-number labels).
'
' NOTE ON THE INFINITY GLYPH
'   The positive-infinity glyph is U+2229 (intersection). Source files are UTF-8,
'   so in a byte-oriented BASIC string that glyph is three bytes wide. This file
'   builds it once with Chr() and always treats it as one unit, so byte counting
'   never breaks the "even run" rule.

' ---------------------------------------------------------------------------
' Shared tables
' ---------------------------------------------------------------------------

Type Row
    decNum As String
    decSigned As String
    decHex As String        ' "" means null
    decBin As String
    waveNum As String
    waveHex As String
    waveBin As String
    laegNum As String
    laegHex As String
    laegBin As String
End Type

Dim Shared digitLetter(0 To 3) As String
Dim Shared hexTab(0 To 3, 0 To 3) As String
Dim Shared binTab(0 To 3, 0 To 1) As String
Dim Shared infGlyph As String
Dim Shared failureCount As Integer
Dim Shared checkCount As Integer

Sub InitTables
    digitLetter(0) = "I"
    digitLetter(1) = "O"
    digitLetter(2) = "A"
    digitLetter(3) = "E"

    hexTab(0, 0) = "K" : hexTab(0, 1) = "J" : hexTab(0, 2) = "I" : hexTab(0, 3) = "L"
    hexTab(1, 0) = "Q" : hexTab(1, 1) = "P" : hexTab(1, 2) = "O" : hexTab(1, 3) = "P"
    hexTab(2, 0) = "C" : hexTab(2, 1) = "B" : hexTab(2, 2) = "A" : hexTab(2, 3) = "B"
    hexTab(3, 0) = "G" : hexTab(3, 1) = "F" : hexTab(3, 2) = "E" : hexTab(3, 3) = "F"

    binTab(0, 0) = "O" : binTab(0, 1) = "O"
    binTab(1, 0) = "O" : binTab(1, 1) = "A"
    binTab(2, 0) = "A" : binTab(2, 1) = "O"
    binTab(3, 0) = "A" : binTab(3, 1) = "A"

    ' U+2229 INTERSECTION as UTF-8 bytes
    infGlyph = Chr(226) + Chr(136) + Chr(169)
End Sub

Function RepeatStr(s As String, n As Integer) As String
    Dim As String out
    Dim As Integer i
    out = ""
    For i = 1 To n
        out = out + s
    Next i
    RepeatStr = out
End Function

' ---------------------------------------------------------------------------
' Values and orderings
' ---------------------------------------------------------------------------

' 1-based positional value: [0] is 1, [1,0] is 5.
Function LaegnaValueBase4(digits() As Integer, n As Integer) As LongInt
    Dim As LongInt mult, value
    Dim As Integer i
    mult = Int(4 ^ (n - 1))
    value = 0
    For i = 0 To n - 1
        value = value + digits(i) * mult
        mult = mult \ 4
    Next i
    LaegnaValueBase4 = value + 1
End Function

' The Waveweaver permutation of a single digit, given the PREVIOUS INPUT digit.
' When the previous digit is 1 or 2: swap 1<->2, then map 0->1, 1->0, 2->3, 3->2.
' The second mapping sees the already-swapped digit, exactly as the reference does.
Function WaveDigit(d As Integer, prev As Integer) As Integer
    Dim As Integer r
    r = d
    If prev = 1 Or prev = 2 Then
        If r = 1 Then
            r = 2
        ElseIf r = 2 Then
            r = 1
        End If
        Select Case r
            Case 0
                r = 1
            Case 1
                r = 0
            Case 2
                r = 3
            Case 3
                r = 2
        End Select
    End If
    WaveDigit = r
End Function

Sub WaveweaverDigitsBase4(digits() As Integer, n As Integer, outDigits() As Integer)
    Dim As Integer i
    For i = 0 To n - 1
        If i = 0 Then
            outDigits(i) = digits(i)
        Else
            outDigits(i) = WaveDigit(digits(i), digits(i - 1))
        End If
    Next i
End Sub

Function WaveweaverValueBase4(digits() As Integer, n As Integer) As LongInt
    Dim As LongInt mult, value
    Dim As Integer i, w
    mult = Int(4 ^ (n - 1))
    value = 0
    For i = 0 To n - 1
        If i = 0 Then
            w = digits(i)
        Else
            w = WaveDigit(digits(i), digits(i - 1))
        End If
        value = value + w * mult
        mult = mult \ 4
    Next i
    WaveweaverValueBase4 = value + 1
End Function

' ---------------------------------------------------------------------------
' Labels
' ---------------------------------------------------------------------------

Function Num2Let(digits() As Integer, n As Integer) As String
    Dim As String s
    Dim As Integer i
    s = ""
    For i = 0 To n - 1
        s = s + digitLetter(digits(i))
    Next i
    Num2Let = s
End Function

' ok = 0 means "no hex label" (odd digit count), stored as null in the databases.
Function Num2Hex(digits() As Integer, n As Integer, ok As Integer) As String
    Dim As String s
    Dim As Integer i
    ok = 0
    If n Mod 2 <> 0 Then
        Num2Hex = ""
        Exit Function
    End If
    ok = 1
    s = ""
    For i = 0 To n - 1 Step 2
        s = s + hexTab(digits(i), digits(i + 1))
    Next i
    Num2Hex = s
End Function

Function Num2Bin(digits() As Integer, n As Integer) As String
    Dim As String s
    Dim As Integer i
    s = ""
    For i = 0 To n - 1
        s = s + binTab(digits(i), 0) + binTab(digits(i), 1)
    Next i
    Num2Bin = s
End Function

' A special row simply doubles its glyph run: W -> WW, and so on.
Function ExtremeBin(label As String) As String
    ExtremeBin = label + label
End Function

Function IsSpecialUnit(u As String) As Integer
    If u = "W" Or u = "V" Or u = "U" Then
        IsSpecialUnit = 1
    ElseIf u = infGlyph Then
        IsSpecialUnit = 1
    Else
        IsSpecialUnit = 0
    End If
End Function

' Hex label of a Wave/Laegna glyph string.
' Order of rules: an even run of one repeated special glyph collapses to half as
' many glyphs; an odd radius has no label; otherwise glyphs are paired.
Function LaegnaWaveHexLabel(numStr As String, R As Integer, ok As Integer) As String
    Dim As Integer unitLen, units, i, n
    Dim As String unit, s
    Dim As Integer digits(0 To 63)

    ok = 0
    If Len(numStr) = 0 Then Exit Function

    If Left(numStr, Len(infGlyph)) = infGlyph Then
        unit = infGlyph
    Else
        unit = Left(numStr, 1)
    End If

    unitLen = Len(unit)
    If unitLen = 0 Then Exit Function
    If Len(numStr) Mod unitLen <> 0 Then Exit Function
    units = Len(numStr) \ unitLen

    If IsSpecialUnit(unit) = 1 And (units Mod 2 = 0) Then
        ok = 1
        LaegnaWaveHexLabel = RepeatStr(unit, units \ 2)
        Exit Function
    End If

    If R Mod 2 <> 0 Then Exit Function

    n = 0
    For i = 1 To Len(numStr)
        Select Case Mid(numStr, i, 1)
            Case "I"
                digits(n) = 0
                n = n + 1
            Case "O"
                digits(n) = 1
                n = n + 1
            Case "A"
                digits(n) = 2
                n = n + 1
            Case "E"
                digits(n) = 3
                n = n + 1
            Case Else
                Exit Function
        End Select
    Next i

    If n Mod 2 <> 0 Then Exit Function
    LaegnaWaveHexLabel = Num2Hex(digits(), n, ok)
End Function

' Binary label straight from a glyph run, so callers do not have to carry the
' digit array around as well.
Function GlyphBin(glyphs As String, ok As Integer) As String
    Dim As Integer digits(0 To 63), n, i
    ok = 0
    n = 0
    For i = 1 To Len(glyphs)
        Select Case Mid(glyphs, i, 1)
            Case "I"
                digits(n) = 0
                n = n + 1
            Case "O"
                digits(n) = 1
                n = n + 1
            Case "A"
                digits(n) = 2
                n = n + 1
            Case "E"
                digits(n) = 3
                n = n + 1
            Case Else
                Exit Function
        End Select
    Next i
    ok = 1
    GlyphBin = Num2Bin(digits(), n)
End Function

' Uppercase hex of a whole decimal value; ok = 0 for "2inf" or "1.5".
Function DecimalHexLabel(numStr As String, ok As Integer) As String
    Dim As Double value
    Dim As LongInt whole
    ok = 0
    If Len(numStr) = 0 Then Exit Function
    If InStr(numStr, ".") > 0 Then Exit Function
    If InStr(LCase(numStr), "inf") > 0 Then Exit Function
    value = Val(numStr)
    whole = CLng(Int(value))
    If CDbl(whole) <> value Then Exit Function
    ok = 1
    If whole < 0 Then
        DecimalHexLabel = "-" + Hex(-whole)
    Else
        DecimalHexLabel = Hex(whole)
    End If
End Function

Function DecimalBinLabel(numStr As String, ok As Integer) As String
    Dim As Double value
    Dim As LongInt whole
    ok = 0
    If Len(numStr) = 0 Then Exit Function
    If InStr(numStr, ".") > 0 Then Exit Function
    If InStr(LCase(numStr), "inf") > 0 Then Exit Function
    value = Val(numStr)
    whole = CLng(Int(value))
    If CDbl(whole) <> value Then Exit Function
    ok = 1
    If whole < 0 Then
        DecimalBinLabel = "-" + Bin(-whole)
    Else
        DecimalBinLabel = Bin(whole)
    End If
End Function

' ---------------------------------------------------------------------------
' Whole number spaces
' ---------------------------------------------------------------------------

' Fill the Decimal column of an ordinary row from its two decimal labels.
Sub DecimalColumn(r As Row, decNum As String, decSigned As String)
    Dim As Integer ok
    r.decNum = decNum
    r.decSigned = decSigned
    r.decHex = DecimalHexLabel(decNum, ok)
    If ok = 0 Then r.decHex = ""
    r.decBin = DecimalBinLabel(decNum, ok)
    If ok = 0 Then r.decBin = ""
End Sub

' Fill the Wave and Laegna columns from their glyph runs.
Sub GlyphColumns(r As Row, waveGlyphs As String, laegGlyphs As String, R As Integer)
    Dim As Integer ok
    r.waveNum = waveGlyphs
    r.waveHex = LaegnaWaveHexLabel(waveGlyphs, R, ok)
    If ok = 0 Then r.waveHex = ""
    r.waveBin = GlyphBin(waveGlyphs, ok)
    If ok = 0 Then r.waveBin = ""

    r.laegNum = laegGlyphs
    r.laegHex = LaegnaWaveHexLabel(laegGlyphs, R, ok)
    If ok = 0 Then r.laegHex = ""
    r.laegBin = GlyphBin(laegGlyphs, ok)
    If ok = 0 Then r.laegBin = ""
End Sub

' A special row: the same glyph repeated, with doubled glyph run as binary label.
Sub SpecialRow(r As Row, glyphText As String, decNum As String, decSigned As String, R As Integer)
    Dim As Integer ok
    DecimalColumn(r, decNum, decSigned)
    r.waveNum = glyphText
    r.waveHex = LaegnaWaveHexLabel(glyphText, R, ok)
    If ok = 0 Then r.waveHex = ""
    r.waveBin = ExtremeBin(glyphText)
    r.laegNum = glyphText
    r.laegHex = r.waveHex
    r.laegBin = r.waveBin
End Sub

' Build the complete space of radius R: 4^R + 4 rows, in canonical order.
Sub NumberList(R As Integer, rows() As Row, count As Integer)
    Dim As Integer length, total, half, idx, j, rest, index, base
    Dim As Integer digits(0 To 63)
    Dim As String glyphs, midValue
    Dim As String waveGlyph()
    Dim As String laegGlyph()

    length = R
    If length < 1 Then length = 1
    total = 1
    For j = 1 To length
        total = total * 4
    Next j
    half = total \ 2

    ReDim waveGlyph(0 To total - 1)
    ReDim laegGlyph(0 To total - 1)
    ReDim rows(0 To total + 3)

    ' Place every digit list in Wave order and in Laegna order.
    For idx = 0 To total - 1
        rest = idx
        For j = length - 1 To 0 Step -1
            digits(j) = rest Mod 4
            rest = rest \ 4
        Next j
        glyphs = Num2Let(digits(), length)
        waveGlyph(WaveweaverValueBase4(digits(), length) - 1) = glyphs
        laegGlyph(LaegnaValueBase4(digits(), length) - 1) = glyphs
    Next idx

    count = 0

    ' Row 0: negative infinity.
    SpecialRow(rows(count), RepeatStr("W", length), "0", "-inf", R)
    count = count + 1

    ' Negative half: Decimal counts up from 1, the sign runs from -8.
    For index = 0 To half - 1
        DecimalColumn(rows(count), Trim(Str(index + 1)), Trim(Str(index - 8)))
        GlyphColumns(rows(count), waveGlyph(index), laegGlyph(index), R)
        count = count + 1
    Next index

    ' The two zeros share the half-way decimal value.
    midValue = Trim(Str(half + 0.5))
    SpecialRow(rows(count), RepeatStr("V", length), midValue, "-0", R)
    count = count + 1
    SpecialRow(rows(count), RepeatStr("U", length), midValue, "+0", R)
    count = count + 1

    ' Positive half: Decimal continues, the sign is explicit.
    For index = 0 To half - 1
        base = index + half
        DecimalColumn(rows(count), Trim(Str(base + 1)), "+" + Trim(Str(index + 1)))
        GlyphColumns(rows(count), waveGlyph(base), laegGlyph(base), R)
        count = count + 1
    Next index

    ' Last row: positive infinity.
    SpecialRow(rows(count), RepeatStr(infGlyph, length), "2inf", "+inf", R)
    count = count + 1
End Sub

' ---------------------------------------------------------------------------
' Self-test
' ---------------------------------------------------------------------------

Sub Expect(context As String, actual As String, expected As String)
    checkCount = checkCount + 1
    If actual <> expected Then
        failureCount = failureCount + 1
        Print "FAIL "; context; ": got '"; actual; "', want '"; expected; "'"
    End If
End Sub

' A "-" cell in the vectors means null, which this port represents as "".
Sub ExpectCell(context As String, actual As String, cell As String)
    If cell = "-" Then
        Expect(context, actual, "")
    Else
        Expect(context, actual, cell)
    End If
End Sub

Function VectorPath(name As String) As String
    Dim As String candidates(0 To 3)
    Dim As Integer i
    candidates(0) = "../vectors/" + name
    candidates(1) = "../../vectors/" + name
    candidates(2) = "vectors/" + name
    candidates(3) = "DataCore/ports/vectors/" + name
    For i = 0 To 3
        If FileExists(candidates(i)) Then
            VectorPath = candidates(i)
            Exit Function
        End If
    Next i
    VectorPath = ""
End Function

Sub SplitCells(line As String, cells() As String, count As Integer)
    Dim As Integer i, start
    count = 0
    start = 1
    For i = 1 To Len(line) + 1
        If i > Len(line) Then
            cells(count) = Mid(line, start)
            count = count + 1
            Exit For
        End If
        If Mid(line, i, 1) = Chr(9) Then
            cells(count) = Mid(line, start, i - start)
            count = count + 1
            start = i + 1
        End If
    Next i
End Sub

Sub ParseDigits(cell As String, digits() As Integer, n As Integer)
    Dim As Integer start, pos
    n = 0
    If Len(cell) = 0 Then Exit Sub
    start = 1
    Do
        pos = InStr(start, cell, ",")
        If pos = 0 Then
            digits(n) = Val(Mid(cell, start))
            n = n + 1
            Exit Do
        End If
        digits(n) = Val(Mid(cell, start, pos - start))
        n = n + 1
        start = pos + 1
    Loop
End Sub

Sub TestDigits
    Dim As String path, line
    Dim As String cells(0 To 15)
    Dim As Integer count, ok, n, i
    Dim As Integer digits(0 To 63)
    Dim As Integer wave(0 To 63)
    Dim As String waveText, hexText, binText

    path = VectorPath("digits.tsv")
    If path = "" Then
        Print "ERROR cannot find digits.tsv (looked in ../vectors, ../../vectors, vectors)"
        failureCount = failureCount + 1
        Exit Sub
    End If

    Open path For Input As #1
    While Not Eof(1)
        Line Input #1, line
        line = Trim(line)
        If Len(line) > 0 And Left(line, 1) <> "#" Then
            SplitCells(line, cells(), count)
            If count <> 7 Then
                Print "ERROR digits.tsv row has "; count; " cells, want 7"
                failureCount = failureCount + 1
            Else
                ParseDigits(cells(0), digits(), n)

                Expect("digits " + cells(0) + " LaegnaValueBase4", _
                       Trim(Str(LaegnaValueBase4(digits(), n))), cells(1))

                WaveweaverDigitsBase4(digits(), n, wave())
                waveText = ""
                For i = 0 To n - 1
                    If i > 0 Then waveText = waveText + ","
                    waveText = waveText + Trim(Str(wave(i)))
                Next i
                Expect("digits " + cells(0) + " WaveweaverDigitsBase4", waveText, cells(2))

                Expect("digits " + cells(0) + " WaveweaverValueBase4", _
                       Trim(Str(WaveweaverValueBase4(digits(), n))), cells(3))

                Expect("digits " + cells(0) + " Num2Let", Num2Let(digits(), n), cells(4))

                hexText = Num2Hex(digits(), n, ok)
                If cells(5) = "-" Then
                    Expect("digits " + cells(0) + " Num2Hex (null)", Trim(Str(ok)), "0")
                Else
                    Expect("digits " + cells(0) + " Num2Hex", hexText, cells(5))
                End If

                Expect("digits " + cells(0) + " Num2Bin", Num2Bin(digits(), n), cells(6))
            End If
        End If
    Wend
    Close #1
End Sub

Sub TestChapters
    Dim As String path, line
    Dim As String cells(0 To 15)
    Dim As Integer count, radius, index, i
    Dim As Row rows()
    Dim As Integer built

    path = VectorPath("chapters.tsv")
    If path = "" Then
        Print "ERROR cannot find chapters.tsv (looked in ../vectors, ../../vectors, vectors)"
        failureCount = failureCount + 1
        Exit Sub
    End If

    Open path For Input As #1
    While Not Eof(1)
        Line Input #1, line
        line = Trim(line)
        If Len(line) > 0 And Left(line, 1) <> "#" Then
            SplitCells(line, cells(), count)
            If count <> 12 Then
                Print "ERROR chapters.tsv row has "; count; " cells, want 12"
                failureCount = failureCount + 1
            Else
                radius = Val(cells(0))
                index = Val(cells(1))
                NumberList(radius, rows(), built)
                If index < 0 Or index >= built Then
                    Print "ERROR R="; radius; " row "; index; " outside 0.."; built - 1
                    failureCount = failureCount + 1
                Else
                    ExpectCell("R=" + cells(0) + " row " + cells(1) + " Decimal.Num", _
                               rows(index).decNum, cells(2))
                    ExpectCell("R=" + cells(0) + " row " + cells(1) + " Decimal.Signed", _
                               rows(index).decSigned, cells(3))
                    ExpectCell("R=" + cells(0) + " row " + cells(1) + " Decimal.Hex", _
                               rows(index).decHex, cells(4))
                    ExpectCell("R=" + cells(0) + " row " + cells(1) + " Decimal.Bin", _
                               rows(index).decBin, cells(5))
                    ExpectCell("R=" + cells(0) + " row " + cells(1) + " Wave.Num", _
                               rows(index).waveNum, cells(6))
                    ExpectCell("R=" + cells(0) + " row " + cells(1) + " Wave.Hex", _
                               rows(index).waveHex, cells(7))
                    ExpectCell("R=" + cells(0) + " row " + cells(1) + " Wave.Bin", _
                               rows(index).waveBin, cells(8))
                    ExpectCell("R=" + cells(0) + " row " + cells(1) + " Laegna.Num", _
                               rows(index).laegNum, cells(9))
                    ExpectCell("R=" + cells(0) + " row " + cells(1) + " Laegna.Hex", _
                               rows(index).laegHex, cells(10))
                    ExpectCell("R=" + cells(0) + " row " + cells(1) + " Laegna.Bin", _
                               rows(index).laegBin, cells(11))
                End If
            End If
        End If
    Wend
    Close #1
End Sub

' ---------------------------------------------------------------------------
' Entry point
' ---------------------------------------------------------------------------

InitTables
failureCount = 0
checkCount = 0
Print "Laegna BASIC port - equivalence self-test"
Print "compiler: FreeBASIC 1.10+ or QB64 Phoenix Edition (see the header comment)"
TestDigits
TestChapters
Print checkCount; " checks, "; failureCount; " failures"
If failureCount > 0 Then
    End 1
End If
Print "OK: this port agrees with the canonical vectors."
End 0
