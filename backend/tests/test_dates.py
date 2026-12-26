"""MA-20: relative dates and times in chat messages, in clinic time."""

from datetime import date, time

import pytest

from mediassist.dates import calendar, correct_weekdays, dates_in, day_label, describe, find_dates, find_times

THURSDAY = date(2026, 12, 17)


@pytest.mark.parametrize(
    "message, expected",
    [
        ("aaj", [("aaj", date(2026, 12, 17))]),
        ("Kal aa sakta hoon?", [("kal", date(2026, 12, 18))]),
        ("tomorrow please", [("tomorrow", date(2026, 12, 18))]),
        ("parson", [("parson", date(2026, 12, 19))]),
        ("next Monday", [("next monday", date(2026, 12, 21))]),
        ("is Friday ko", [("is friday", date(2026, 12, 18))]),
        ("agle jumma", [("agle jumma", date(2026, 12, 18))]),
        ("Thursday", [("thursday", date(2026, 12, 17))]),  # today counts
        ("next Thursday", [("next thursday", date(2026, 12, 24))]),
        ("peer ko", [("peer", date(2026, 12, 21))]),
        ("hafte ko", [("hafte", date(2026, 12, 19))]),
        ("agle hafte", []),  # "next week", not Saturday
        ("sun lo", []),
        ("Dr. Sara kab free hain?", []),
    ],
)
def test_find_dates(message, expected):
    assert find_dates(message, THURSDAY) == expected


@pytest.mark.parametrize(
    "message, expected",
    [
        ("subah 10 baje", [("subah 10 baje", time(10, 0))]),
        ("10 baje subah", [("10 baje subah", time(10, 0))]),
        ("shaam 5 baje", [("shaam 5 baje", time(17, 0))]),
        ("dopahar 2 baje", [("dopahar 2 baje", time(14, 0))]),
        ("raat 8 baje", [("raat 8 baje", time(20, 0))]),
        ("3 baje", [("3 baje", time(15, 0))]),  # a bare afternoon hour
        ("saadhe 10 baje", [("saadhe 10 baje", time(10, 30))]),
        ("sawa 11", [("sawa 11", time(11, 15))]),
        ("pone 10", [("pone 10", time(9, 45))]),
        ("10:30", [("10:30", time(10, 30))]),
        ("5pm", [("5pm", time(17, 0))]),
        ("9 am", [("9 am", time(9, 0))]),
        ("2 din baad", []),
        ("appointment 12", []),
    ],
)
def test_find_times(message, expected):
    assert find_times(message) == expected


def test_describe_for_the_prompt():
    assert describe("kal subah 10 baje", THURSDAY) == (
        "Dates and times in the user's latest message, in clinic time: "
        "'kal' = Friday 2026-12-18; 'subah 10 baje' = 10:00."
    )
    assert describe("hello", THURSDAY) == ""


def test_calendar_covers_the_booking_window():
    days = calendar(THURSDAY).split(", ")
    assert days[0] == "Thu 2026-12-17" and days[-1] == "Thu 2026-12-31"
    assert len(days) == 15


# --- Weekdays in replies (MA-33) ---

SATURDAY = date(2026, 12, 26)


def test_day_label():
    assert day_label(date(2027, 1, 5)) == "Tuesday 5 January"


def test_dates_in_a_tool_result():
    assert dates_in('{"slot_start": "2026-12-29T10:00", "id": 2026, "x": "2026-13-45"}') == {date(2026, 12, 29)}


@pytest.mark.parametrize(
    "reply, expected",
    [
        ("Booked for Friday 29 December at 10:00.", "Booked for Tuesday 29 December at 10:00."),
        ("Friday, 29 December", "Tuesday, 29 December"),
        ("**Friday** 29 December", "**Tuesday** 29 December"),
        ("Friday\u202f29\u202fDecember", "Tuesday\u202f29\u202fDecember"),
        ("Friday the 29th of December", "Tuesday the 29th of December"),
        ("Friday, December 29, 2026", "Tuesday, December 29, 2026"),
        ("29 December (Friday)", "29 December (Tuesday)"),
        ("Fri 29 Dec", "Tue 29 Dec"),
        ("Friday 2026-12-29", "Tuesday 2026-12-29"),
        ("jumma 29 December ko 10 baje", "Tuesday 29 December ko 10 baje"),
        ("- Friday 28 December: 09:00\n- Friday 5 January: 10:00", "- Monday 28 December: 09:00\n- Tuesday 5 January: 10:00"),
        ("Monday 3 February 2025", "Monday 3 February 2025"),  # right for its year
        # Left alone: already right, no date beside it, or a year nobody gave
        ("Tuesday 29 December", "Tuesday 29 December"),
        ("mangal 29 December", "mangal 29 December"),
        ("Not free 28 December, Tuesday 29 December is.", "Not free 28 December, Tuesday 29 December is."),
        ("Free on Friday from 10:00 to 13:00", "Free on Friday from 10:00 to 13:00"),
        ("Monday 3 February", "Monday 3 February"),
        ("Friday 31 November", "Friday 31 November"),
        ("Friday 31 November 2026", "Friday 31 November 2026"),
    ],
)
def test_correct_weekdays(reply, expected):
    assert correct_weekdays(reply, SATURDAY) == expected


def test_a_known_date_gives_the_year():
    # A past visit on 29 December 2025, a Monday; without it, the date is this year's Tuesday.
    past = {date(2025, 12, 29)}
    assert correct_weekdays("Last visit: Monday 29 December.", SATURDAY, past) == "Last visit: Monday 29 December."
    assert correct_weekdays("Last visit: Friday 29 December.", SATURDAY, past) == "Last visit: Monday 29 December."
    both = past | {date(2026, 12, 29)}
    assert correct_weekdays("Friday 29 December", SATURDAY, both) == "Friday 29 December"  # can't tell which
