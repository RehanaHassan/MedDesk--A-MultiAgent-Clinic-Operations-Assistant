"""Free times in chat: what the model is shown, and a check of what it then says.

`check_slots` returns every free Slot, up to a few hundred for the whole booking window.
A small model given that list mixes the days up and offers a time that is taken. So:

1. **The model sees less** (`shorten`): the times grouped by day. One day is given in
   full; for several days, the first `TIMES_PER_DAY` of each of the first `DAYS_SHOWN`
   days, with how many more there are.
2. **The reply is checked** (`checked_reply`): a time offered for a day on which it is not
   free is never shown. The reply is replaced by the free times the tool returned. A reply
   cut off at `TIMES_PER_DAY` times says that there are more.

The booking rules still refuse a taken Slot whatever the chat says; this keeps the chat
from offering one.
"""

from __future__ import annotations

import json
import re
from collections.abc import Iterable, Mapping, Sequence
from datetime import date, timedelta
from typing import Any

from langchain_core.messages import BaseMessage, HumanMessage, ToolMessage

from mediassist import dates
from mediassist.coordinator import Language

TOOL = "check_slots"
TIMES_PER_DAY = 6
DAYS_SHOWN = 5
LISTED = TIMES_PER_DAY  # a reply with this many times of one day was cut short if the day has others

_CLOCK = re.compile(r"\b(\d{1,2}):(\d{2})\s*(am|pm|a\.m\.|p\.m\.)?", re.IGNORECASE)
_ISO_TIME = re.compile(r"T(\d{2}:\d{2})")
_SAYS_MORE = re.compile(r"\b(more|other|others|mazeed|mazid|aur bhi)\b", re.IGNORECASE)


def shorten(result: Mapping[str, Any]) -> dict[str, Any]:
    """A `check_slots` result for the model: times by day, instead of one long list."""
    by_day: dict[str, list[str]] = {}
    for slot in result.get("slots", []):
        day, _, clock = str(slot).partition("T")
        by_day.setdefault(day, []).append(clock[:5])
    several = len(by_day) > 1
    shown = {day: times[:TIMES_PER_DAY] if several else times for day, times in list(by_day.items())[:DAYS_SHOWN]}
    short = {key: value for key, value in result.items() if key not in ("slots", "days", "slot_minutes")}
    short["days"] = {day: label for day, label in result.get("days", {}).items() if day in shown}
    short["free"] = shown
    short["more_that_day"] = {day: len(by_day[day]) - len(times) for day, times in shown.items() if len(by_day[day]) > len(times)}
    short["later_days_with_free_times"] = [day for day in by_day if day not in shown]
    return short


def _results(messages: Iterable[BaseMessage]) -> list[dict[str, Any]]:
    """The shortened check_slots results among an agent's messages; refusals are skipped."""
    found = []
    for message in messages:
        if isinstance(message, ToolMessage) and message.name == TOOL and message.status != "error":
            try:
                data = json.loads(message.content if isinstance(message.content, str) else "")
            except ValueError:
                continue
            if isinstance(data, dict) and isinstance(data.get("free"), dict):
                found.append(data)
    return found


def _clock_times(match: re.Match[str]) -> set[str]:
    """What a written time can mean, as HH:MM. Without am/pm, 5:15 may be 17:15."""
    hour, minute, half = int(match[1]), match[2], (match[3] or "").lower()
    if half.startswith("p") and hour < 12:
        hour += 12
    elif half.startswith("a") and hour == 12:
        hour = 0
    meant = {f"{hour:02}:{minute}"}
    if not half and 1 <= hour < 12:
        meant.add(f"{hour + 12:02}:{minute}")
    return meant


def _offers(reply: str, today: date, days: Sequence[date]) -> list[tuple[set[date], set[str]]]:
    """Each time in a reply with the days it is offered for: the last day named before it,
    or, before any day is named, all the days the tool returned."""
    marks: list[tuple[int, str, Any]] = [(start, "day", {day}) for start, day in dates.written_dates(reply, today, days)]
    for start, weekday in dates.named_days(reply, today):
        # "Monday" is the Monday the tool returned, which may be next week's.
        marks.append((start, "day", {d for d in days if d.weekday() == weekday.weekday()} or {weekday}))
    for start, day in dates.relative_days(reply, today):
        marks.append((start, "day", {day}))
    marks += [(match.start(), "time", _clock_times(match)) for match in _CLOCK.finditer(reply)]
    current, offers = set(days), []
    for _start, kind, value in sorted(marks, key=lambda mark: mark[0]):
        if kind == "day":
            current = value
        else:
            offers.append((current, value))
    return offers


def _excused(messages: Sequence[BaseMessage], part: Sequence[BaseMessage]) -> set[str]:
    """Times a reply may name though they are not free: those the user wrote ("18:00 is
    taken") and those in the other tools' results (their own Appointments)."""
    named: set[str] = set()
    for message in messages:
        if isinstance(message, HumanMessage) and isinstance(message.content, str):
            named |= {f"{moment:%H:%M}" for _phrase, moment in dates.find_times(message.content)}
            for match in _CLOCK.finditer(message.content):
                named |= _clock_times(match)
    for message in part:
        if isinstance(message, ToolMessage) and message.name != TOOL and isinstance(message.content, str):
            named |= set(_ISO_TIME.findall(message.content))
    return named


def free_times_text(results: Sequence[Mapping[str, Any]], language: Language) -> str:
    """The free times the tool returned, in set words."""
    urdu = language is Language.ROMAN_URDU
    blocks = []
    for result in results:
        doctor = result.get("doctor_name", "Doctor")
        if not result["free"]:
            blocks.append(
                f"{doctor} ke paas un dinon mein koi waqt khali nahi hai." if urdu else f"{doctor} has no free times on those days."
            )
            continue
        lines = [f"{doctor} in waqton par free hain:" if urdu else f"{doctor} is free at these times:"]
        for day, times in result["free"].items():
            left = result.get("more_that_day", {}).get(day, 0) + max(0, len(times) - TIMES_PER_DAY)
            more = (f" (aur {left} mazeed)" if urdu else f" (and {left} more)") if left else ""
            lines.append(f"- {result['days'].get(day, day)}: {', '.join(times[:TIMES_PER_DAY])}{more}")
        blocks.append("\n".join(lines))
    return "\n\n".join(blocks)


def checked_reply(
    reply: str, messages: Sequence[BaseMessage], part: Sequence[BaseMessage], today: date, language: Language
) -> str:
    """The reply, safe to show: no time offered on a day it is not free, and a partial list
    says so. `messages` is the Conversation; `part` the agent's own messages for this request."""
    results = _results(part)
    if not results:
        return reply
    free: dict[date, set[str]] = {}
    left: dict[date, int] = {}
    for result in results:
        for day, times in result["free"].items():
            free.setdefault(date.fromisoformat(day), set()).update(times)
            left[date.fromisoformat(day)] = result.get("more_that_day", {}).get(day, 0)

    excused = _excused(messages, part)
    offered: dict[date, set[str]] = {}
    for days, times in _offers(reply, today, sorted(free)):
        matching = {day: times & free.get(day, set()) for day in days if times & free.get(day, set())}
        if not matching and not times & excused:
            return free_times_text(results, language)
        if len(matching) == 1:
            ((day, found),) = matching.items()
            offered.setdefault(day, set()).update(found)

    partial = any(len(found) >= LISTED and len(free[day]) + left[day] > len(found) for day, found in offered.items())
    if partial and not _SAYS_MORE.search(reply):
        reply = reply.rstrip() + (
            "\n\nIs ke ilawa bhi waqt khali hain: jo waqt chahiye, bata dein."
            if language is Language.ROMAN_URDU
            else "\n\nThere are more free times: tell me what time suits you."
        )
    return reply
