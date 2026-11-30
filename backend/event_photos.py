"""
Attach photo links to an event, or replace them.
Photos are stored as links 
"""

import mimetypes
import uuid
from urllib.parse import unquote, urlparse

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from db.models.event import Event
from db.models.event_photo import EventPhoto
from db.models.photo import Photo


def _file_name(url: str) -> str:
    name = unquote(urlparse(url).path.rsplit("/", 1)[-1])
    return name[:255] or "photo"


def add_photos(
    db: Session, event: Event, urls: list[str], uploader_id: uuid.UUID | None
) -> None:
    """Link these images to the event. The first one is the cover."""
    for position, url in enumerate(urls):
        name = _file_name(url)
        photo = Photo(
            id=uuid.uuid4(),
            uploader_id=uploader_id,
            file_name=name,
            file_url=url,
            file_size_bytes=0,
            mime_type=mimetypes.guess_type(name)[0] or "image/jpeg",
        )
        db.add(photo)
        db.flush()
        db.add(
            EventPhoto(
                event_id=event.id,
                photo_id=photo.id,
                is_cover=position == 0,
                display_order=position,
            )
        )


def clear_photos(db: Session, event: Event) -> None:
    """Unlink all of the event's images, and delete any image no event uses."""
    photo_ids = list(
        db.scalars(select(EventPhoto.photo_id).where(EventPhoto.event_id == event.id))
    )
    if not photo_ids:
        return
    db.execute(delete(EventPhoto).where(EventPhoto.event_id == event.id))
    still_used = set(
        db.scalars(
            select(EventPhoto.photo_id).where(EventPhoto.photo_id.in_(photo_ids))
        )
    )
    unused = [pid for pid in photo_ids if pid not in still_used]
    if unused:
        db.execute(delete(Photo).where(Photo.id.in_(unused)))
    # Forget the old links, so the reloaded event shows the new ones.
    db.expire(event, ["event_photo_links"])
