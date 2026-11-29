"""Find event listings inside a page or feed. Each listing is a plain dict."""

import json
import re
import warnings

from bs4 import BeautifulSoup, XMLParsedAsHTMLWarning

_NEXT_LEVEL_KEYS = ("@graph", "itemListElement", "item")


def _is_event(node: dict) -> bool:
    kinds = node.get("@type")
    if isinstance(kinds, str):
        kinds = [kinds]
    if not isinstance(kinds, list):
        return False
    for kind in kinds:
        if isinstance(kind, str):
            name = kind.rsplit("/", 1)[-1]
            if name.endswith("Event") or name == "Festival":
                return True
    return False


def _walk(node):
    """Every schema.org Event inside one parsed JSON-LD value."""
    if isinstance(node, list):
        for item in node:
            yield from _walk(item)
    elif isinstance(node, dict):
        if _is_event(node):
            yield node
            return
        for key in _NEXT_LEVEL_KEYS:
            if key in node:
                yield from _walk(node[key])


def parse_jsonld(html: str) -> list[dict]:
    """schema.org Event objects embedded in a web page."""
    soup = BeautifulSoup(html, "html.parser")
    listings = []
    for tag in soup.find_all("script", type="application/ld+json"):
        try:
            data = json.loads(tag.string or tag.get_text())
        except ValueError:
            continue  # a broken block should not hide the good ones
        listings.extend(_walk(data))
    return listings


def _unfold(text: str) -> list[str]:
    """iCalendar wraps long lines: a line that starts with a space continues."""
    lines: list[str] = []
    for line in text.replace("\r\n", "\n").replace("\r", "\n").split("\n"):
        if line[:1] in (" ", "\t") and lines:
            lines[-1] += line[1:]
        else:
            lines.append(line)
    return lines


def _unescape(value: str) -> str:
    return re.sub(r"\\(.)", lambda m: "\n" if m.group(1) in "nN" else m.group(1), value)


_ICAL_FIELDS = {
    "SUMMARY": "summary",
    "DESCRIPTION": "description",
    "LOCATION": "location",
    "URL": "url",
    "UID": "uid",
    "GEO": "geo",
    "STATUS": "status",
    "DTSTART": "dtstart",
    "DTEND": "dtend",
}


def parse_ical(text: str) -> list[dict]:
    """The VEVENT entries of an iCalendar (.ics) feed."""
    listings = []
    current: dict | None = None
    for line in _unfold(text):
        marker = line.strip().upper()
        if marker == "BEGIN:VEVENT":
            current = {}
        elif marker == "END:VEVENT":
            if current:
                listings.append(current)
            current = None
        elif current is not None and ":" in line:
            head, _, value = line.partition(":")
            name, *params = head.split(";")
            field = _ICAL_FIELDS.get(name.strip().upper())
            if field is None:
                continue
            current[field] = _unescape(value.strip())
            for param in params:
                if param.upper().startswith("TZID="):
                    current[f"{field}_tzid"] = param[5:].strip('"')
    return listings


def parse_sitemap(xml: str) -> list[tuple[str, str | None]]:
    """The (address, last-modified) pairs listed in a sitemap.xml."""
    with warnings.catch_warnings():
        # html.parser reads a sitemap fine; this avoids needing lxml.
        warnings.simplefilter("ignore", XMLParsedAsHTMLWarning)
        soup = BeautifulSoup(xml, "html.parser")
    pages = []
    for entry in soup.find_all("url"):
        loc = entry.find("loc")
        if loc is None or not loc.get_text(strip=True):
            continue
        modified = entry.find("lastmod")
        pages.append(
            (
                loc.get_text(strip=True),
                modified.get_text(strip=True) if modified else None,
            )
        )
    return pages


PARSERS = {"jsonld": parse_jsonld, "ical": parse_ical}
