"""Save raw listings, then turn them into events.

store_raw keeps every listing exactly as found, so nothing is lost if
the conversion rules change.
process_pending validates each one with
the same EventCreate rules organizers face and creates the event.
"""

import hashlib
import json
import mimetypes
import re
from dataclasses import dataclass
from datetime import datetime, timezone
from urllib.parse import unquote, urljoin, urlparse

from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from db.models.event import Event
from db.models.event_photo import EventPhoto
from db.models.photo import Photo
from db.models.scraped_event import ScrapedEvent
from schemas import EventCreate, _as_utc

from .normalize import extras, to_event_fields
from .tagging import pick_tags

PENDING = "pending"
PROCESSED = "processed"
FAILED = "failed"
SKIPPED = "skipped"  # already over, so not worth showing

# What each parser is called in scraped_events.scrape_method.
METHOD_NAMES = {"jsonld": "beautifulsoup_jsonld", "ical": "ical_ingestor"}
METHOD_KEYS = {name: key for key, name in METHOD_NAMES.items()}


@dataclass
class StoreResult:
    new: int = 0
    already_known: int = 0


@dataclass
class ProcessResult:
    processed: int = 0
    failed: int = 0
    skipped: int = 0


def listing_key(page_url: str, raw: dict, method: str) -> str:
    """A stable address for one listing, used to avoid saving it twice.

    The page it was crawled from (``_page_url``), else the listing's own address,
    else the page it was found on plus its id, else a fingerprint of its contents.
    """
    own = raw.get("_page_url") or raw.get("url") or raw.get("@id")
    if isinstance(own, str) and own.strip():
        full = urljoin(page_url, own.strip())
        if full.startswith(("http://", "https://")):
            return full
    uid = raw.get("uid")
    if isinstance(uid, str) and uid.strip():
        return f"{page_url}#{uid.strip()}"
    text = json.dumps(raw, sort_keys=True, default=str)
    return f"{page_url}#{hashlib.sha1(text.encode()).hexdigest()[:16]}"


def store_raw(
    session: Session, page_url: str, method: str, listings: list[dict]
) -> StoreResult:
    """Save listings as pending records. Listings already saved are skipped."""
    result = StoreResult()
    seen: set[str] = set()
    for raw in listings:
        key = listing_key(page_url, raw, method)
        known = key in seen or session.scalar(
            select(ScrapedEvent.id).where(ScrapedEvent.source_url == key)
        )
        if known:
            result.already_known += 1
            continue
        seen.add(key)
        session.add(
            ScrapedEvent(
                source_url=key,
                scrape_method=METHOD_NAMES[method],
                # Round-trip through JSON so the stored copy is plain data.
                raw_data=json.loads(json.dumps(raw, default=str)),
                status=PENDING,
            )
        )
        result.new += 1
    session.commit()
    return result


def is_known(session: Session, source_url: str) -> bool:
    """Has this address been saved already, whatever happened to it since?"""
    return (
        session.scalar(
            select(ScrapedEvent.id).where(ScrapedEvent.source_url == source_url)
        )
        is not None
    )


def store_empty_page(session: Session, page_url: str, method: str, reason: str) -> None:
    """Remember a page that had no events, so later runs don't fetch it again."""
    session.add(
        ScrapedEvent(
            source_url=page_url,
            scrape_method=METHOD_NAMES[method],
            raw_data={"_page_url": page_url, "_error": reason},
            status=FAILED,
        )
    )
    session.commit()


def _describe(error: Exception) -> str:
    if isinstance(error, ValidationError):
        first = error.errors()[0]
        place = ".".join(str(part) for part in first["loc"])
        return f"{place}: {first['msg']}" if place else first["msg"]
    return str(error)


def _existing_event(session: Session, data: EventCreate) -> Event | None:
    """An event with the same title and start that was also scraped."""
    candidates = session.scalars(
        select(Event).where(Event.title == data.title, Event.creator_id.is_(None))
    )
    for event in candidates:
        if _as_utc(event.start_time) == data.start_time:
            return event
    return None


def _decorate(session: Session, event: Event, raw: dict) -> None:
    """Give a new scraped event its tags and its picture."""
    image, keywords = extras(raw)
    about = re.sub(r"(^|\n\n)Source: \S+$", "", event.description or "")
    text = f"{event.title} {about} {keywords}"
    event.tags = pick_tags(session, text)
    if image:
        name = unquote(urlparse(image).path.rsplit("/", 1)[-1])[:255] or "image"
        photo = Photo(
            uploader_id=None,
            file_name=name,
            file_url=image,  # the picture stays on the original site
            file_size_bytes=0,
            mime_type=mimetypes.guess_type(name)[0] or "image/jpeg",
        )
        session.add(photo)
        session.flush()
        session.add(EventPhoto(event_id=event.id, photo_id=photo.id, is_cover=True))


def process_pending(
    session: Session, now: datetime | None = None, limit: int | None = None
) -> ProcessResult:
    """Turn pending records into events (or mark them failed or skipped)."""
    now = now or datetime.now(timezone.utc)
    result = ProcessResult()
    stmt = (
        select(ScrapedEvent)
        .where(ScrapedEvent.status == PENDING)
        .order_by(ScrapedEvent.scraped_at, ScrapedEvent.id)
    )
    if limit is not None:
        stmt = stmt.limit(limit)

    for record in session.scalars(stmt).all():
        try:
            method = METHOD_KEYS.get(record.scrape_method)
            if method is None:
                raise ValueError(f"unknown scrape method {record.scrape_method!r}")
            data = EventCreate(
                **to_event_fields(record.raw_data, method, record.source_url)
            )
        except (ValueError, ValidationError) as error:
            record.status = FAILED
            record.raw_data = {**record.raw_data, "_error": _describe(error)}
            result.failed += 1
            session.commit()
            continue

        ends = data.end_time or data.start_time
        if ends < now:
            record.status = SKIPPED
            result.skipped += 1
        else:
            event = _existing_event(session, data)
            if event is None:
                # No organizer: creator_id stays empty for scraped events.
                event = Event(
                    **data.model_dump(exclude={"tag_ids", "photo_urls"}),
                    creator_id=None,
                )
                session.add(event)
                session.flush()
                _decorate(session, event, record.raw_data)
            record.parsed_event_id = event.id
            record.status = PROCESSED
            result.processed += 1
        session.commit()
    return result
