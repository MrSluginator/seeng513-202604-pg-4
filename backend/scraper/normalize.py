"""Turn one raw listing into the fields of a Flare event."""

import os
import re
import html
from datetime import date, datetime, time, timezone
from decimal import Decimal, InvalidOperation
from zoneinfo import ZoneInfo

from bs4 import BeautifulSoup

# Times without a timezone are read as this one (Calgary).
LOCAL_TZ = ZoneInfo(os.getenv("SCRAPER_TIMEZONE", "America/Edmonton"))

DEFAULT_CURRENCY = "CAD"
# some sites use characters with no width causing spacing issues in description
INVISIBLE = re.compile("[\u200b\u2060\ufeff\u00ad]")


def _ignore_utc_offset() -> bool:
    """Read every clock time as Calgary time and ignore any UTC offset."""
    return os.getenv("SCRAPER_IGNORE_OFFSETS", "1").lower() not in (
        "0",
        "false",
        "no",
    )


def _space_sentences(word: str) -> str:
    """Put a space after a full stop that runs straight into a capital letter,
    unless the word is a web address or an email."""
    if "://" in word or "@" in word or word.lower().startswith("www."):
        return word
    return re.sub(r"([a-z]{2}[.!?])([A-Z])", r"\1 \2", word)


def _text(value) -> str | None:
    """Plain text from a string that may contain HTML, or None if empty."""
    if not isinstance(value, str):
        return None
    if "<" in value:
        value = BeautifulSoup(value, "html.parser").get_text(" ", strip=True)
    value = html.unescape(value)
    value = INVISIBLE.sub("", value)
    value = re.sub(r"\s+", " ", value).strip()
    value = " ".join(_space_sentences(word) for word in value.split(" "))
    return value or None


def _summary(description: str | None) -> str | None:
    if description is None or len(description) <= 255:
        return description
    return description[:252].rsplit(" ", 1)[0] + "..."


def _iso_datetime(value) -> datetime | None:
    if value is None:
        return None
    if not isinstance(value, str):
        raise ValueError(f"unreadable date {value!r}")
    value = value.strip()
    try:
        if re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
            parsed = datetime.combine(date.fromisoformat(value), time.min, LOCAL_TZ)
        else:
            parsed = datetime.fromisoformat(value)
    except ValueError:
        raise ValueError(f"unreadable date {value!r}") from None
    if parsed.tzinfo is None or _ignore_utc_offset:
        parsed = parsed.replace(tzinfo=LOCAL_TZ)
    return parsed.astimezone(timezone.utc)


def _ical_datetime(value, tzid=None) -> datetime | None:
    if not value:
        return None
    value = value.strip()
    try:
        if re.fullmatch(r"\d{8}", value):
            day = datetime.strptime(value, "%Y%m%d")
            return day.replace(tzinfo=LOCAL_TZ).astimezone(timezone.utc)
        if re.fullmatch(r"\d{8}T\d{6}Z", value):
            return datetime.strptime(value, "%Y%m%dT%H%M%SZ").replace(
                tzinfo=timezone.utc
            )
        if re.fullmatch(r"\d{8}T\d{6}", value):
            zone = LOCAL_TZ
            if tzid:
                try:
                    zone = ZoneInfo(tzid)
                except (KeyError, ValueError):
                    pass  # an unknown timezone name: fall back to Calgary
            naive = datetime.strptime(value, "%Y%m%dT%H%M%S")
            return naive.replace(tzinfo=zone).astimezone(timezone.utc)
    except ValueError:
        pass
    raise ValueError(f"unreadable date {value!r}")


def _price(value) -> Decimal | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        price = Decimal(str(value).replace(",", "").replace("$", "").strip())
    except InvalidOperation:
        return None  # e.g. "Free" or "TBA"
    if not price.is_finite() or price < 0:
        return None
    return price.quantize(Decimal("0.01"))


def _coordinate(value) -> Decimal | None:
    try:
        number = Decimal(str(value))
    except InvalidOperation:
        return None
    if not number.is_finite():
        return None
    return number.quantize(Decimal("0.000001"))


def _jsonld_prices(raw: dict):
    offers = raw.get("offers")
    if isinstance(offers, dict):
        offers = [offers]
    if not isinstance(offers, list):
        return None, None, None
    prices: list[Decimal] = []
    currency = None
    for offer in offers:
        if not isinstance(offer, dict):
            continue
        for key in ("price", "lowPrice", "highPrice"):
            price = _price(offer.get(key))
            if price is not None:
                prices.append(price)
        code = offer.get("priceCurrency")
        if isinstance(code, str) and len(code.strip()) == 3:
            currency = code.strip().upper()
    if not prices:
        return None, None, currency
    low, high = min(prices), max(prices)
    return low, (high if high > low else None), currency


def _jsonld_location(raw: dict):
    place = raw.get("location")
    if isinstance(place, list):
        place = place[0] if place else None
    if isinstance(place, str):
        return _text(place), None, None
    if not isinstance(place, dict):
        return None, None, None

    name = _text(place.get("name"))
    street = locality = None
    address = place.get("address")
    if isinstance(address, str):
        street = _text(address)
    elif isinstance(address, dict):
        street = _text(address.get("streetAddress"))
        locality = _text(address.get("addressLocality"))

    first = name or street
    parts = [part for part in (first, locality) if part]
    if len(parts) == 2 and parts[0] == parts[1]:
        parts = parts[:1]
    location_name = ", ".join(parts)[:255] or None

    latitude = longitude = None
    geo = place.get("geo")
    if isinstance(geo, dict):
        latitude = _coordinate(geo.get("latitude"))
        longitude = _coordinate(geo.get("longitude"))
    return location_name, latitude, longitude


def _from_jsonld(raw: dict) -> dict:
    status = raw.get("eventStatus")
    if isinstance(status, str) and status.endswith("EventCancelled"):
        raise ValueError("the event is cancelled")
    description = _text(raw.get("description"))
    price_min, price_max, currency = _jsonld_prices(raw)
    location_name, latitude, longitude = _jsonld_location(raw)
    return {
        "title": _text(raw.get("name")),
        "summary": _summary(description),
        "description": description,
        "start_time": _iso_datetime(raw.get("startDate")),
        "end_time": _iso_datetime(raw.get("endDate")),
        "price_min": price_min,
        "price_max": price_max,
        "currency": currency or DEFAULT_CURRENCY,
        "location_name": location_name,
        "latitude": latitude,
        "longitude": longitude,
    }


def _from_ical(raw: dict) -> dict:
    if str(raw.get("status", "")).upper() == "CANCELLED":
        raise ValueError("the event is cancelled")
    description = _text(raw.get("description"))
    place = _text(raw.get("location"))
    latitude = longitude = None
    geo = raw.get("geo")
    if isinstance(geo, str) and ";" in geo:
        lat_text, _, lng_text = geo.partition(";")
        latitude, longitude = _coordinate(lat_text), _coordinate(lng_text)
    return {
        "title": _text(raw.get("summary")),
        "summary": _summary(description),
        "description": description,
        "start_time": _ical_datetime(raw.get("dtstart"), raw.get("dtstart_tzid")),
        "end_time": _ical_datetime(raw.get("dtend"), raw.get("dtend_tzid")),
        "price_min": None,
        "price_max": None,
        "currency": DEFAULT_CURRENCY,
        "location_name": place[:255] if place else None,
        "latitude": latitude,
        "longitude": longitude,
    }


def _image_url(raw: dict) -> str | None:
    """The first usable image address of a JSON-LD listing."""
    image = raw.get("image")
    for item in image if isinstance(image, list) else [image]:
        if isinstance(item, dict):
            item = item.get("url") or item.get("contentUrl")
        if isinstance(item, str) and item.strip().startswith(("http://", "https://")):
            return item.strip()[:2000]
    return None


def _keywords(raw: dict) -> str:
    """Words the site itself uses to describe the event, as one string."""
    found = []
    for key in ("keywords", "categories", "category", "about"):
        value = raw.get(key)
        for item in value if isinstance(value, list) else [value]:
            if isinstance(item, dict):
                item = item.get("name")
            if isinstance(item, str):
                found.append(item)
    return " ".join(found)


def extras(raw: dict) -> tuple[str | None, str]:
    """(image address, keywords) for a listing; neither is part of EventCreate."""
    return _image_url(raw), _keywords(raw)


def to_event_fields(raw: dict, method: str, source_url: str | None = None) -> dict:
    """The fields of an event, ready for EventCreate. Raises ValueError if the
    listing has no usable title or start time, or is cancelled."""
    if method == "jsonld":
        fields = _from_jsonld(raw)
    elif method == "ical":
        fields = _from_ical(raw)
    else:
        raise ValueError(f"unknown method {method!r}")
    if not fields["title"]:
        raise ValueError("the listing has no title")
    if fields["start_time"] is None:
        raise ValueError("the listing has no start time")
    if source_url and source_url.startswith(("http://", "https://")):
        source = f"Source: {source_url.split('#')[0]}"
        fields["description"] = (
            f"{fields['description']}\n\n{source}" if fields["description"] else source 
        )
    return fields
