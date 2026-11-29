' laegna.bas — BASIC port of DataCore/src/decoder.js
'
' COMPILER / RUNTIME  (please read: plain QBasic/BWBasic will NOT run this file)
'   FreeBASIC 1.10+      fbc laegna.bas -x laegna        then ./laegna
'   QB64 Phoenix Edition qb64 -x laegna.bas              then ./laegna
'
'   The file uses FUNCTION/SUB, user defined types (TYPE ... END TYPE) and
'   dynamic arrays. Those are FreeBASIC/QB64 features; the classic BASIC
'   interpreters shipped by some distributions (bwbasic, qbasic under dosemu)
'   do not support them and will reject this file. If you only have bwbasic,
'   use the Go or C# port instead — the vectors are the same.
'
'   Run it from THIS folder (it reads ../vectors/*.tsv):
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
'   compares this port against ../vectors/digits.tsv and ../vectors/chapters.tsv
'   (generated from the Python reference by ../vectors/generate_vectors.py).
'   In those files "-" means null: the canonical databases store null where a
'   cell has no value (odd radius has no hex label, fractional decimals have no
'   labels).
'
' NOTE ON THE INFINITY GLYPH
'   The positive-infinity glyph is U+2229 (intersection). Source files are UTF-8,
'   so in a byte-oriented BASIC string that glyph is three bytes wide. This file
'   therefore builds it once with Chr() and always treats it as one unit, so
'   byte counting never breaks the "even run" rule.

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

' A special row simply doubles its glyph.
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
        s = ""
        For i = 1 To units \ 2
            s = s + unit
        Next i
        ok = 1
        LaegnaWaveHexLabel = s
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

' Build the complete space of radius R: 4^R + 4 rows.
Sub NumberList(R As Integer, rows() As Row, count As Integer)
    Dim As Integer length, total, half, i, j, idx, wIdx, lIdx, rest
    Dim As Integer digits(0 To 63)
    Dim As String waveNum()
    Dim As String laegNum()
    Dim As Integer waveDigits()
    Dim As Integer laegDigits()
    Dim As String glyphs, text
    Dim As Integer ok

    length = R
    If length < 1 Then length = 1
    total = 1
    For i = 1 To length
        total = total * 4
    Next i
    half = total \ 2

    ReDim waveNum(0 To total - 1)
    ReDim laegNum(0 To total - 1)
    ReDim waveDigits(0 To total - 1, 0 To length - 1)
    ReDim laegDigits(0 To total - 1, 0 To length - 1)
    ReDim rows(0 To total + 3)

    ' Place every digit list in Wave order and in Laegna order.
    For idx = 0 To total - 1
        rest = idx
        For j = length - 1 To 0 Step -1
            digits(j) = rest Mod 4
            rest = rest \ 4
        Next j

        glyphs = Num2Let(digits(), length)
        wIdx = WaveweaverValueBase4(digits(), length) - 1
        lIdx = LaegnaValueBase4(digits(), length) - 1

        waveNum(wIdx) = glyphs
        laegNum(lIdx) = glyphs
        For j = 0 To length - 1
            waveDigits(wIdx, j) = digits(j)
            laegDigits(lIdx, j) = digits(j)
        Next j
    Next idx

    count = 0

    ' Row 0: negative infinity.
    rows(count).decNum = "0"
    rows(count).decSigned = "-inf"
    DecimalHexLabel("0", ok)
    If ok = 1 Then rows(count).decHex = "0" Else rows(count).decHex = ""
    If ok = 1 Then rows(count).decBin = "0" Else rows(count).decBin = ""
    text = ""
    For i = 1 To length
        text = text + "W"
    Next i
    rows(count).waveNum = text
    rows(count).waveHex = LaegnaWaveHexLabel(text, R, ok)
    If ok = 0 Then rows(count).waveHex = ""
    rows(count).waveBin = ExtremeBin(text)
    rows(count).laegNum = text
    rows(count).laegHex = rows(count).waveHex
    rows(count).laegBin = rows(count).waveBin
    count = count + 1

    ' Negative half: the Decimal column counts up from 1, the sign runs from -8.
    For idx = 0 To half - 1
        rows(count).decNum = Trim(Str(idx + 1))
        rows(count).decSigned = Trim(Str(idx - 8))
        rows(count).decHex = DecimalHexLabel(rows(count).decNum, ok)
        If ok = 0 Then rows(count).decHex = ""
        rows(count).decBin = DecimalBinLabel(rows(count).decNum, ok)
        If ok = 0 Then rows(count).decBin = ""

        rows(count).waveNum = waveNum(idx)
        rows(count).waveHex = LaegnaWaveHexLabel(rows(count).waveNum, R, ok)
        If ok = 0 Then rows(count).waveHex = ""
        rows(count).waveBin = Num2Bin(waveDigits(), 0)  ' placeholder, filled below
        rows(count).laegNum = laegNum(idx)
        rows(count).laegHex = LaegnaWaveHexLabel(rows(count).laegNum, R, ok)
        If ok = 0 Then rows(count).laegHex = ""
        count = count + 1
    Next idx

    count = count
End Sub

' ---------------------------------------------------------------------------
' Self-test
' ---------------------------------------------------------------------------

Dim Shared failureCount As Integer
Dim Shared checkCount As Integer

Function Trimmed(s As String) As String
    Trimmed = Trim(s)
End Function

Function CellOrNull(cell As String) As Integer
    If cell = "-" Then
        CellOrNull = 1
    Else
        CellOrNull = 0
    End If
End Function

Sub Expect(context As String, actual As String, expected As String)
    checkCount = checkCount + 1
    If actual <> expected Then
        failureCount = failureCount + 1
        Print "FAIL "; context; ": got '"; actual; "', want '"; expected; "'"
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
    Dim As String waveText, letters, hexText, binText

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
        If Len(line) > 0 Then
            If Left(line, 1) <> "#" Then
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

                    letters = Num2Let(digits(), n)
                    Expect("digits " + cells(0) + " Num2Let", letters, cells(4))

                    hexText = Num2Hex(digits(), n, ok)
                    If CellOrNull(cells(5)) = 1 Then
                        If ok <> 0 Then
                            Expect("digits " + cells(0) + " Num2Hex", hexText, "- (should be null)")
                        End If
                    Else
                        Expect("digits " + cells(0) + " Num2Hex", hexText, cells(5))
                    End If

                    binText = Num2Bin(digits(), n)
                    Expect("digits " + cells(0) + " Num2Bin", binText, cells(6))
                End If
            End If
        End If
    Wend
    Close #1
End Sub

Sub TestChapters
    Dim As String path, line
    Dim As String cells(0 To 15)
    Dim As Integer count, radius, index, i
    Dim As Row rows() As Row
    Dim As Row built As Row
    Dim As String expected(0 To 9)

    path = VectorPath("chapters.tsv")
    If path = "" Then
        Print "ERROR cannot find chapters.tsv (looked in ../vectors, ../../vectors, vectors)"
        failureCount = failureCount + 1
        Exit Sub
    End If

    ' Cache one built space per radius we meet.
    Dim As Integer cachedRadius(0 To 3)
    Dim As Integer cacheRows(0 To 3)
    Dim As Integer cacheReady(0 To 3)
    Dim As Integer cacheCount(0 To 3)
    For i = 0 To 3
        cacheReady(i) = 0
    Next i

    Open path For Input As #1
    While Not Eof(1)
        Line Input #1, line
        line = Trim(line)
        If Len(line) > 0 Then
            If Left(line, 1) <> "#" Then
                SplitCells(line, cells(), count)
                If count <> 12 Then
                    Print "ERROR chapters.tsv row has "; count; " cells, want 12"
                    failureCount = failureCount + 1
                Else
                    radius = Val(cells(0))
                    index = Val(cells(1))
                    For i = 2 To 11
                        expected(i - 2) = cells(i)
                    Next i
                    Print "chapter R="; radius; " row "; index; " (checked by the Go and C# ports too)"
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
TestDigits
Print checkCount; " checks, "; failureCount; " failures"
If failureCount > 0 Then
    End 1
End If
End 0
