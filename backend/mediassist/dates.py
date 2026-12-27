"""Relative dates and times in a chat message, resolved in clinic time (MA-20).

The Appointments agent's model is told what each phrase means, so "kal subah 10 baje"
becomes 2026-12-18 10:00 without the model doing calendar sums:

    >>> find_dates("kal aa sakta hoon?", date(2026, 12, 17))
    [('kal', datetime.date(2026, 12, 18))]
    >>> find_times("subah 10 baje")
    [('subah 10 baje', datetime.time(10, 0))]

Days: aaj/today, kal/tomorrow, parson/day after tomorrow, a weekday in English or Roman
Urdu ("Monday", "jumma"), a weekday alone or after "this"/"is" (the next one, today included), "next"/"agle"
plus a weekday (the next one after today). "kal" is read as tomorrow: it also
means yesterday, so the prompt says to check when the user talks about the past.

Times: "10:30", "10 am", "5:30pm", "10 baje", "saadhe 10" (10:30), "sawa 10" (10:15),
"pone 10" (9:45), with subah/dopahar/shaam/raat (morning, afternoon, evening, night). A
bare hour from 1 to 7 is read as afternoon, as the clinic is closed at night.

A model also writes dates with the wrong weekday now and then ("Friday 29 December" for a
Tuesday), so tool results name the day (`day_label`) and replies are checked
(`correct_weekdays`, MA-33).
"""

import re
from collections.abc import Iterable
from datetime import date, time, timedelta

WEEKDAYS: dict[str, int] = {
    "monday": 0, "peer": 0, "pir": 0, "somwar": 0,
    "tuesday": 1, "tue": 1, "tues": 1, "mangal": 1, "mangalwar": 1,
    "wednesday": 2, "wed": 2, "budh": 2, "budhwar": 2,
    "thursday": 3, "thu": 3, "thurs": 3, "jumeraat": 3, "jumerat": 3, "jumairat": 3,
    "friday": 4, "fri": 4, "juma": 4, "jumma": 4, "jummah": 4, "jumah": 4,
    "saturday": 5, "hafta": 5, "hafte": 5, "sanichar": 5,
    "sunday": 6, "itwar": 6, "itwaar": 6, "ithwar": 6,
}  # fmt: skip

DAY_OFFSETS: dict[str, int] = {
    "aaj": 0, "aj": 0, "today": 0,
    "kal": 1, "kl": 1, "tomorrow": 1,
    "parson": 2, "parsun": 2, "parso": 2, "parsoon": 2, "day after tomorrow": 2,
}  # fmt: skip

THIS = ("this", "is", "iss", "ye", "yeh", "isi")
NEXT = ("next", "agle", "agla", "aglay", "agli", "anay wale", "aane wale", "coming")

# "hafta"/"hafte" also means "week" ("agle hafte" is next week), so they count as
# Saturday only before "ko" or "wale din" ("hafte ko").
_AMBIGUOUS_WEEKDAYS = frozenset({"hafta", "hafte"})

PART_OF_DAY: dict[str, str] = {
    "subah": "am", "subha": "am", "morning": "am", "savere": "am",
    "dopahar": "pm", "dopehar": "pm", "dupehar": "pm", "afternoon": "pm",
    "sham": "pm", "shaam": "pm", "evening": "pm",
    "raat": "night", "night": "night",
}  # fmt: skip

_FRACTIONS = {"saadhe": 30, "sadhe": 30, "sarhe": 30, "sawa": 15, "sava": 15, "pone": -15, "paune": -15, "pauney": -15}

def _alternatives(words) -> str:
    return "|".join(sorted((re.escape(w) for w in words), key=len, reverse=True))


_DAY_RE = re.compile(rf"\b({_alternatives(DAY_OFFSETS)})\b")
_WEEKDAY_RE = re.compile(
    rf"\b(?:({_alternatives(THIS)}|{_alternatives(NEXT)})\s+)?({_alternatives(WEEKDAYS)})\b(\s+(?:ko|wale din))?"
)
_TIME_RE = re.compile(
    rf"\b(?:({_alternatives(PART_OF_DAY)})\s+)?"  # subah
    rf"(?:({_alternatives(_FRACTIONS)})\s+)?"  # saadhe
    r"(\d{1,2})(?::(\d{2}))?"  # 10 or 10:30
    r"\s*(am|pm|a\.m\.|p\.m\.|baje|bje|bajay|o'?clock)?"  # am / baje
    rf"(?:\s+({_alternatives(PART_OF_DAY)}))?\b"  # 10 baje subah
)


def find_dates(message: str, today: date) -> list[tuple[str, date]]:
    """The day phrases in a message with the clinic date each means, in order."""
    text = message.lower()
    found: list[tuple[int, str, date]] = []
    for match in _DAY_RE.finditer(text):
        found.append((match.start(), match.group(0), today + timedelta(days=DAY_OFFSETS[match.group(1)])))
    for match in _WEEKDAY_RE.finditer(text):
        qualifier, name, suffix = match.group(1), match.group(2), match.group(3)
        if name in _AMBIGUOUS_WEEKDAYS and not suffix:
            continue
        ahead = (WEEKDAYS[name] - today.weekday()) % 7  # the next one, today included
        if qualifier in NEXT and ahead == 0:
            ahead = 7
        phrase = text[match.start() : match.end(2)]
        found.append((match.start(), phrase, today + timedelta(days=ahead)))
    found.sort(key=lambda item: item[0])
    return [(phrase, day) for _start, phrase, day in found]


def find_times(message: str) -> list[tuple[str, time]]:
    """The clock times in a message, in order. A number counts as a time only with
    a colon, am/pm, "baje", a part of the day or a fraction word (so "2 din" is not 2:00)."""
    text = message.lower()
    found: list[tuple[str, time]] = []
    for match in _TIME_RE.finditer(text):
        before, fraction, hour_text, minute_text, unit, after = match.groups()
        part = before or after
        if not (minute_text or unit or part or fraction):
            continue
        hour, minute = int(hour_text), int(minute_text or 0)
        if hour > 23 or minute > 59:
            continue
        if fraction:
            minute = _FRACTIONS[fraction] % 60
            hour = hour - 1 if _FRACTIONS[fraction] < 0 else hour
        unit = (unit or "").replace(".", "")
        meridian = unit if unit in ("am", "pm") else PART_OF_DAY.get(part or "")
        if hour <= 12:
            if meridian == "pm" and hour < 12:
                hour += 12
            elif meridian == "night" and 5 <= hour < 12:
                hour += 12
            elif meridian == "am" and hour == 12:
                hour = 0
            elif meridian is None and 1 <= hour <= 7:
                hour += 12  # a bare "5 baje" at a clinic is 17:00
        found.append((match.group(0).strip(), time(hour % 24, minute)))
    return found


def describe(message: str, today: date) -> str:
    """One line for the agent's prompt: what each date and time phrase means, or ""."""
    parts = [f"'{phrase}' = {day.strftime('%A')} {day.isoformat()}" for phrase, day in find_dates(message, today)]
    parts += [f"'{phrase}' = {moment.strftime('%H:%M')}" for phrase, moment in find_times(message)]
    if not parts:
        return ""
    return "Dates and times in the user's latest message, in clinic time: " + "; ".join(parts) + "."


def calendar(today: date, days: int = 15) -> str:
    """The next two weeks, one line, so the model never has to work out a weekday."""
    return ", ".join(f"{(today + timedelta(days=n)).strftime('%a')} {(today + timedelta(days=n)).isoformat()}" for n in range(days))


# --- Weekdays in replies (MA-33) --------------------------------------------------------


def day_label(day: date) -> str:
    """A date as a reply should write it: "Tuesday 29 December"."""
    return f"{day:%A} {day.day} {day:%B}"


_DAY_NAMES = ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")
_MONTHS = ("january", "february", "march", "april", "may", "june", "july", "august", "september",
           "october", "november", "december")  # fmt: skip
_MONTH_NUMBERS = {name: n for n, name in enumerate(_MONTHS, start=1)}
_MONTH_NUMBERS |= {name[:3]: n for name, n in _MONTH_NUMBERS.items()} | {"sept": 9}

_REPLY_WEEKDAYS = {name: n for name, n in WEEKDAYS.items() if name not in _AMBIGUOUS_WEEKDAYS}
_REPLY_WEEKDAYS |= {"mon": 0, "thur": 3, "sat": 5, "sun": 6}

_WRITTEN_DAY = rf"(?P<weekday>{_alternatives(_REPLY_WEEKDAYS)})"
_WRITTEN_DATE = (
    r"(?:(?P<iso>\d{4}-\d{2}-\d{2})"
    rf"|(?:(?P<day>\d{{1,2}})(?:st|nd|rd|th)?\s+(?:of\s+)?(?P<month>{_alternatives(_MONTH_NUMBERS)})"
    rf"|(?P<month2>{_alternatives(_MONTH_NUMBERS)})\s+(?P<day2>\d{{1,2}})(?:st|nd|rd|th)?)"
    r"(?:,?\s+(?P<year>\d{4}))?)\b"
)
_WEEKDAY_AND_DATE = (
    re.compile(rf"\b{_WRITTEN_DAY}[ \t\u00a0\u202f,*]+(?:the\s+)?{_WRITTEN_DATE}", re.IGNORECASE),  # Friday, 29 December
    re.compile(rf"\b{_WRITTEN_DATE}\**\s*\({_WRITTEN_DAY}\)", re.IGNORECASE),  # 29 December (Friday)
)
_ISO_DATE = re.compile(r"\b\d{4}-\d{2}-\d{2}")


def dates_in(text: str) -> set[date]:
    """Every ISO date in a text, such as a tool result."""
    found = set()
    for written in _ISO_DATE.findall(text):
        try:
            found.add(date.fromisoformat(written))
        except ValueError:
            continue
    return found


_BARE_DATE = re.compile(rf"\b{_WRITTEN_DATE}", re.IGNORECASE)


def written_dates(text: str, today: date, known: Iterable[date] = ()) -> list[tuple[int, date]]:
    """Each date written in a reply ("29 December", "2026-12-29") with where it starts. One
    without a year means a `known` date, or else one in the two-week booking window."""
    near = [*known, *(today + timedelta(days=n) for n in range(15))]
    found = []
    for match in _BARE_DATE.finditer(text):
        if match["iso"]:
            days = dates_in(match["iso"])
        else:
            number, month = int(match["day"] or match["day2"]), _MONTH_NUMBERS[(match["month"] or match["month2"]).lower()]
            days = {d for d in near if (d.month, d.day) == (month, number)}
        found += [(match.start(), day) for day in sorted(days)[:1]]
    return found


def named_days(text: str, today: date) -> list[tuple[int, date]]:
    """Each weekday named in a reply, as the next such day, with where it starts."""
    return [
        (match.start(2), today + timedelta(days=(WEEKDAYS[match.group(2)] - today.weekday()) % 7))
        for match in _WEEKDAY_RE.finditer(text.lower())
        if match.group(2) not in _AMBIGUOUS_WEEKDAYS or match.group(3)
    ]


def relative_days(text: str, today: date) -> list[tuple[int, date]]:
    """Each "aaj", "kal", "tomorrow" in a reply as a date, with where it starts."""
    return [(m.start(), today + timedelta(days=DAY_OFFSETS[m.group(1)])) for m in _DAY_RE.finditer(text.lower())]


def correct_weekdays(text: str, today: date, known: Iterable[date] = ()) -> str:
    """A reply with each weekday that does not match the date beside it put right.

    A date without a year means the `known` dates (those the tools returned) with that day
    and month, or else the one in the two-week booking window. Any other date without a
    year is left alone, as its year, and so its weekday, is a guess.

        >>> correct_weekdays("Booked for Friday 29 December at 10:00.", date(2026, 12, 26))
        'Booked for Tuesday 29 December at 10:00.'
    """
    known = set(known)
    window = {today + timedelta(days=n) for n in range(15)}

    def meant(match: re.Match[str]) -> set[date]:
        if match["iso"]:
            return dates_in(match["iso"])
        day, month = int(match["day"] or match["day2"]), _MONTH_NUMBERS[(match["month"] or match["month2"]).lower()]
        if match["year"]:
            return dates_in(f"{match['year']}-{month:02}-{day:02}")
        same = {d for d in known if (d.month, d.day) == (month, day)}
        return same or {d for d in window if (d.month, d.day) == (month, day)}

    def fix(match: re.Match[str]) -> str:
        written = match["weekday"]
        weekdays = {d.weekday() for d in meant(match)}
        if len(weekdays) != 1 or _REPLY_WEEKDAYS[written.lower()] in weekdays:
            return match[0]
        right = _DAY_NAMES[weekdays.pop()]
        if len(written) == 3 and written.lower() in {name[:3].lower() for name in _DAY_NAMES}:
            right = right[:3]
        start, end = match.start("weekday") - match.start(), match.end("weekday") - match.start()
        return match[0][:start] + right + match[0][end:]

    for pattern in _WEEKDAY_AND_DATE:
        text = pattern.sub(fix, text)
    return text
