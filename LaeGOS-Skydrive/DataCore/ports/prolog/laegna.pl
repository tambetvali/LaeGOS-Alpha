%% laegna.pl — Prolog port of DataCore/src/decoder.js
%%
%% COMPILER / RUNTIME
%%   Requires SWI-Prolog 7.4 or newer (tested syntax: SWI 9.x). No other Prolog
%%   package is needed; the test suite uses library(plunit), which ships with SWI.
%%   Run the suite from this folder with:
%%
%%       swipl -g run_tests -t halt test_laegna.pl
%%
%%   (GNU Prolog or SICStus would need small edits: split_string/4,
%%   atomic_list_concat/2 and library(plunit) are SWI extensions.)
%%
%% WHAT THIS IS
%%   The canonical number space, ported. The reference implementation is
%%   Examples/decoder.py (hand-written, canonical); DataCore/src/decoder.js is
%%   the JavaScript translation; this file is the Prolog translation of the same
%%   rules. It must produce identical results, and test_laegna.pl proves that
%%   against the shared golden vectors in ../vectors/.
%%
%% DATA SHAPES
%%   A digit list is a plain list of integers 0..3, most significant digit
%%   first: [0,1,2,3].
%%   A row is
%%       row(dec(Num, Signed, Hex, Bin), glyph(WaveNum, WaveHex, WaveBin),
%%           glyph(LaegnaNum, LaegnaHex, LaegnaBin))
%%   where Num/Signed are atoms, and Hex/Bin are either an atom or the atom
%%   `null` — the canonical databases store null for "this cell has no value"
%%   (an odd radius has no hex label, a non-whole decimal has no labels).
%%
%% DO NOT "IMPROVE" THIS FILE
%%   The JSON databases are the specification. If a rule here disagrees with
%%   Examples/numbers.json, this file is wrong. See ../README.md.

:- module(laegna, [
    digit_glyph/2,
    glyph_digit/2,
    laegna_value/2,
    wave_digits/2,
    wave_value/2,
    num2let/2,
    num2hex/2,
    num2bin/2,
    extreme_bin/2,
    count_r/2,
    laegna_wave_hex_label/3,
    decimal_hex_label/2,
    decimal_bin_label/2,
    number_list/2
]).

%% ---------------------------------------------------------------------------
%% Glyph tables. The order is fixed: I=0, O=1, A=2, E=3.
%% ---------------------------------------------------------------------------

digit_glyph(0, 'I').
digit_glyph(1, 'O').
digit_glyph(2, 'A').
digit_glyph(3, 'E').

glyph_digit('I', 0).
glyph_digit('O', 1).
glyph_digit('A', 2).
glyph_digit('E', 3).

%% Two Laegna digits collapse into one hex glyph: row, column.
hex_table([
    ['K', 'J', 'I', 'L'],
    ['Q', 'P', 'O', 'P'],
    ['C', 'B', 'A', 'B'],
    ['G', 'F', 'E', 'F']
]).

%% One Laegna digit expands into two binary glyphs.
bin_glyph(0, 'OO').
bin_glyph(1, 'OA').
bin_glyph(2, 'AO').
bin_glyph(3, 'AA').

%% The four special rows use these glyphs.
special_glyph(Char) :-
    char_code(Char, Code),
    memberchk(Code, [0'W, 0'V, 0'U, 8745]).   % 8745 is the intersection sign

%% ---------------------------------------------------------------------------
%% Values and orderings
%% ---------------------------------------------------------------------------

%% laegna_value(+Digits, -Value)
%%   Positional base-4 value, 1-based: [0] is 1, [1,0] is 5.
laegna_value(Digits, Value) :-
    length(Digits, Length),
    Start is 4 ^ (Length - 1),
    laegna_value_(Digits, Start, 0, Sum),
    Value is Sum + 1.

laegna_value_([], _, Acc, Acc).
laegna_value_([Digit | Rest], Mult, Acc, Sum) :-
    Acc1 is Acc + Digit * Mult,
    Mult1 is Mult div 4,
    laegna_value_(Rest, Mult1, Acc1, Sum).

%% wave_digits(+DigitsIn, -DigitsOut)
%%   The Waveweaver permutation. The decision uses the PREVIOUS digit of the
%%   INPUT; the second mapping sees the already-swapped digit. Reimplementing it
%%   "cleanly" as one combined table changes the canonical rows, so don't.
wave_digits(DigitsIn, DigitsOut) :-
    wave_digits_(DigitsIn, none, DigitsOut).

wave_digits_([], _, []).
wave_digits_([Digit | Rest], Previous, [Wave | Waves]) :-
    wave_one(Digit, Previous, Wave),
    wave_digits_(Rest, Digit, Waves).

wave_one(Digit, none, Digit) :- !.
wave_one(Digit, Previous, Wave) :-
    ( Previous =:= 1 ; Previous =:= 2 ), !,
    swap12(Digit, Swapped),
    remap(Swapped, Wave).
wave_one(Digit, _, Digit).

swap12(1, 2) :- !.
swap12(2, 1) :- !.
swap12(Digit, Digit).

remap(0, 1) :- !.
remap(1, 0) :- !.
remap(2, 3) :- !.
remap(3, 2).

%% wave_value(+Digits, -Value) — 1-based position in Wave order.
wave_value(Digits, Value) :-
    length(Digits, Length),
    Start is 4 ^ (Length - 1),
    wave_value_(Digits, none, Start, 0, Sum),
    Value is Sum + 1.

wave_value_([], _, _, Acc, Acc).
wave_value_([Digit | Rest], Previous, Mult, Acc, Sum) :-
    wave_one(Digit, Previous, Wave),
    Acc1 is Acc + Wave * Mult,
    Mult1 is Mult div 4,
    wave_value_(Rest, Digit, Mult1, Acc1, Sum).

%% ---------------------------------------------------------------------------
%% Labels
%% ---------------------------------------------------------------------------

%% num2let(+Digits, -Atom) — [0,1,2,3] becomes 'IOAE'.
num2let(Digits, Atom) :-
    maplist(digit_glyph, Digits, Glyphs),
    atomic_list_concat(Glyphs, Atom).

%% num2hex(+Digits, -Atom) — fails on an odd digit count, which is how the
%% canonical files express "no hex label".
num2hex(Digits, Hex) :-
    length(Digits, Length),
    0 =:= Length mod 2,
    num2hex_(Digits, Glyphs),
    atomic_list_concat(Glyphs, Hex).

num2hex_([], []).
num2hex_([First, Second | Rest], [Glyph | Glyphs]) :-
    hex_glyph(First, Second, Glyph),
    num2hex_(Rest, Glyphs).

hex_glyph(First, Second, Glyph) :-
    hex_table(Table),
    nth0(First, Table, Row),
    nth0(Second, Row, Glyph).

%% num2bin(+Digits, -Atom) — every digit becomes two glyphs.
num2bin(Digits, Atom) :-
    maplist(bin_glyph, Digits, Glyphs),
    atomic_list_concat(Glyphs, Atom).

%% extreme_bin(+Label, -Atom) — a special row simply doubles its glyph.
extreme_bin(Label, Atom) :-
    atomic_list_concat([Label, Label], Atom).

%% laegna_wave_hex_label(+Text, +Radius, -Hex)
%%   In this order: an even run of one repeated special glyph collapses to half
%%   as many glyphs; an odd radius has no label; otherwise the glyphs are read
%%   as digits and paired through num2hex.
laegna_wave_hex_label(Text, Radius, Hex) :-
    text_chars(Text, Chars),
    (   special_run(Chars, Hex)
    ->  true
    ;   0 =:= Radius mod 2,
        maplist(glyph_digit, Chars, Digits),
        length(Digits, Length),
        0 =:= Length mod 2,
        num2hex(Digits, Hex)
    ).

special_run([Char | Rest], Atom) :-
    maplist(=(Char), Rest),
    special_glyph(Char),
    length([Char | Rest], Length),
    0 =:= Length mod 2,
    Half is Length // 2,
    length(HalfChars, Half),
    maplist(=(Char), HalfChars),
    atomic_list_concat(HalfChars, Atom).

%% decimal_hex_label(+Text, -Atom) — uppercase hex of a whole decimal value.
%% Fails for '2inf' and for fractional values such as '1.5'.
decimal_hex_label(DecimalNum, Hex) :-
    whole_number(DecimalNum, Value),
    (   Value < 0
    ->  Magnitude is -Value,
        format(atom(Lower), '~16r', [Magnitude]),
        upcase_atom(Lower, Upper),
        atomic_list_concat(['-', Upper], Hex)
    ;   format(atom(Lower), '~16r', [Value]),
        upcase_atom(Lower, Hex)
    ).

%% decimal_bin_label(+Text, -Atom) — binary of a whole decimal value.
decimal_bin_label(DecimalNum, Bin) :-
    whole_number(DecimalNum, Value),
    (   Value < 0
    ->  Magnitude is -Value,
        format(atom(MagnitudeBin), '~2r', [Magnitude]),
        atomic_list_concat(['-', MagnitudeBin], Bin)
    ;   format(atom(Bin), '~2r', [Value])
    ).

whole_number(Text, Value) :-
    text_chars(Text, Chars),
    catch(number_codes(Number, Chars), _, fail),
    integer(Number),
    Value = Number.

%% ---------------------------------------------------------------------------
%% Whole number spaces
%% ---------------------------------------------------------------------------

%% count_r(+Radius, -Lists) — every digit list of that length.
count_r(Radius, Lists) :-
    Length is max(1, Radius),
    findall(List, (length(List, Length), maplist(between(0, 3), List)), Lists).

%% number_list(+Radius, -Rows) — the complete space: 4**Radius + 4 rows.
number_list(Radius, Rows) :-
    Length is max(1, Radius),
    count_r(Length, AllDigits),
    Total is 4 ^ Length,
    Half is Total // 2,

    length(Empty, Total),
    maplist(=(empty), Empty),
    fill_slots(AllDigits, Empty, Full),

    repeat_text('W', Length, NegativeInfinity),
    special_row(NegativeInfinity, '0', '-inf', Radius, RowNegativeInfinity),

    MidValue is Half + 0.5,
    format(atom(MidText), '~w', [MidValue]),
    repeat_text('V', Length, MinusZero),
    repeat_text('U', Length, PlusZero),
    special_row(MinusZero, MidText, '-0', Radius, RowMinusZero),
    special_row(PlusZero, MidText, '+0', Radius, RowPlusZero),

    char_code(InfinityGlyph, 8745),
    repeat_text(InfinityGlyph, Length, PositiveInfinity),
    special_row(PositiveInfinity, '2inf', '+inf', Radius, RowPositiveInfinity),

    negative_rows(0, Half, Full, Radius, NegativeRows),
    positive_rows(0, Half, Half, Full, Radius, PositiveRows),
    append([RowNegativeInfinity | NegativeRows],
           [RowMinusZero, RowPlusZero | PositiveRows],
           Middle),
    append(Middle, [RowPositiveInfinity], Rows).

%% fill_slots(+DigitLists, +Empty, -Full) — place each list in Wave and Laegna order.
fill_slots([], Full, Full).
fill_slots([Digits | Rest], Full0, Full) :-
    wave_value(Digits, WaveValue),
    WaveIndex is WaveValue - 1,
    laegna_value(Digits, LaegnaValue),
    LaegnaIndex is LaegnaValue - 1,
    num2let(Digits, Glyphs),
    put_slot(WaveIndex, Full0, wave(Glyphs, Digits), Full1),
    put_slot(LaegnaIndex, Full1, laegna(Glyphs, Digits), Full2),
    fill_slots(Rest, Full2, Full).

put_slot(0, [_ | Tail], Value, [Value | Tail]) :- !.
put_slot(Index, [Head | Tail], Value, [Head | Rest]) :-
    Index > 0,
    Index1 is Index - 1,
    put_slot(Index1, Tail, Value, Rest).

%% The signed offset is fixed by the canonical script: 4**2 / 2 = 8.
negative_rows(Index, Half, _, _, []) :-
    Index >= Half, !.
negative_rows(Index, Half, Full, Radius, [Row | Rows]) :-
    nth0(Index, Full, wave(WaveNum, WaveDigits)),
    nth0(Index, Full, laegna(LaegnaNum, LaegnaDigits)),
    Decimal is Index + 1,
    format(atom(DecimalNum), '~w', [Decimal]),
    Signed is Index - 8,
    format(atom(SignedNum), '~w', [Signed]),
    decimal_column(DecimalNum, SignedNum, DecimalColumn),
    glyph_column(WaveNum, WaveDigits, Radius, WaveColumn),
    glyph_column(LaegnaNum, LaegnaDigits, Radius, LaegnaColumn),
    Row = row(DecimalColumn, WaveColumn, LaegnaColumn),
    Next is Index + 1,
    negative_rows(Next, Half, Full, Radius, Rows).

positive_rows(Index, Half, _, _, _, []) :-
    Index >= Half, !.
positive_rows(Index, Half, Offset, Full, Radius, [Row | Rows]) :-
    Base is Index + Offset,
    nth0(Base, Full, wave(WaveNum, WaveDigits)),
    nth0(Base, Full, laegna(LaegnaNum, LaegnaDigits)),
    Decimal is Base + 1,
    format(atom(DecimalNum), '~w', [Decimal]),
    Signed is Index + 1,
    format(atom(SignedNum), '+~w', [Signed]),
    decimal_column(DecimalNum, SignedNum, DecimalColumn),
    glyph_column(WaveNum, WaveDigits, Radius, WaveColumn),
    glyph_column(LaegnaNum, LaegnaDigits, Radius, LaegnaColumn),
    Row = row(DecimalColumn, WaveColumn, LaegnaColumn),
    Next is Index + 1,
    positive_rows(Next, Half, Offset, Full, Radius, Rows).

special_row(Glyph, DecimalNum, SignedNum, Radius, Row) :-
    decimal_column(DecimalNum, SignedNum, DecimalColumn),
    (   laegna_wave_hex_label(Glyph, Radius, Hex)
    ->  true
    ;   Hex = null
    ),
    extreme_bin(Glyph, Bin),
    Column = glyph(Glyph, Hex, Bin),
    Row = row(DecimalColumn, Column, Column).

decimal_column(Num, Signed, dec(Num, Signed, Hex, Bin)) :-
    (   decimal_hex_label(Num, HexValue)
    ->  Hex = HexValue
    ;   Hex = null
    ),
    (   decimal_bin_label(Num, BinValue)
    ->  Bin = BinValue
    ;   Bin = null
    ).

glyph_column(Num, Digits, Radius, glyph(Num, Hex, Bin)) :-
    (   laegna_wave_hex_label(Num, Radius, HexValue)
    ->  Hex = HexValue
    ;   Hex = null
    ),
    num2bin(Digits, Bin).

%% ---------------------------------------------------------------------------
%% Small helpers
%% ---------------------------------------------------------------------------

%% text_chars(?Text, -Chars) — accept an atom, a string or a char list.
text_chars(Text, Chars) :-
    is_list(Text), !,
    Chars = Text.
text_chars(Text, Chars) :-
    atom(Text), !,
    atom_chars(Text, Chars).
text_chars(Text, Chars) :-
    string(Text), !,
    string_chars(Text, Chars).

%% repeat_text(+Glyph, +Count, -Atom)
repeat_text(Glyph, Count, Atom) :-
    length(Chars, Count),
    maplist(=(Glyph), Chars),
    atomic_list_concat(Chars, Atom).
