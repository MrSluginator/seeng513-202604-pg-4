"""what one signed-in user may see about another."""

import uuid
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from db.database import get_db
from db.models.event import Event
from db.models.event_photo import EventPhoto
from db.models.review import Review
from db.models.user import User
from db.models.user_settings import UserSettings
from deps import ORGANIZER, get_current_user
from event_filters import (
    EventFilters,
    SortField,
    build_event_conditions,
    event_filters,
    event_sort_expr,
)
from schemas import EventList, EventSummary

router = APIRouter(tags=["profiles"])


class PublicProfile(BaseModel):
    id: uuid.UUID
    username: str
    is_organizer: bool
    spark_rating: int
    profile_picture_url: str | None = None
    social_links: dict[str, str] = {}
    member_since: datetime
    review_count: int
    events_hosted: int | None = None


@router.get("/users/{user_id}", response_model=PublicProfile)
def get_profile(
    user_id: uuid.UUID,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> PublicProfile:
    """Another user's public profile. Any signed-in user can look; guests cannot."""
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")

    settings = db.get(UserSettings, user.id)
    links = settings.social_links if settings and settings.social_links else {}

    review_count = db.scalar(
        select(func.count()).select_from(Review).where(Review.user_id == user.id)
    )
    is_organizer = user.account_type == ORGANIZER
    events_hosted = (
        db.scalar(
            select(func.count()).select_from(Event).where(Event.creator_id == user.id)
        )
        if is_organizer
        else None
    )

    return PublicProfile(
        id=user.id,
        username=user.username,
        is_organizer=is_organizer,
        spark_rating=user.spark_rating,
        profile_picture_url=settings.profile_picture_url if settings else None,
        # Only plain text values: the page decides how to show them.
        social_links={k: v for k, v in links.items() if isinstance(v, str)},
        member_since=user.created_at,
        review_count=review_count or 0,
        events_hosted=None if events_hosted is None else events_hosted,
    )


@router.get("/users/{user_id}/events", response_model=EventList)
def get_user_events(
    user_id: uuid.UUID,
    filters: EventFilters = Depends(event_filters),
    sort: SortField = "start_time",
    order: Literal["asc", "desc"] = "asc",
    include_past: bool = False,
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> EventList:
    """The events one user has posted, same shape as GET /events.
 
    Upcoming events only unless include_past=true. Accepts the same filters
    and sorting as GET /events. A user who has posted nothing (a standard
    account, say) gets an empty list; an unknown user gets a 404.
    """
    if db.get(User, user_id) is None:
        raise HTTPException(status_code=404, detail="User not found")
 
    conditions, dists = build_event_conditions(filters)
    conditions.append(Event.creator_id == user_id)
    if not include_past:
        conditions.append(Event.start_time >= datetime.now(timezone.utc))
 
    total = db.scalar(select(func.count()).select_from(Event).where(*conditions))
 
    sort_expr = event_sort_expr(sort, dists)
    direction = sort_expr.desc() if order == "desc" else sort_expr.asc()
    stmt = (
        select(Event)
        .options(
            selectinload(Event.creator).selectinload(User.settings),
            selectinload(Event.tags),
            selectinload(Event.event_photo_links).selectinload(EventPhoto.photo),
        )
        .where(*conditions)
        .order_by(direction.nulls_last(), Event.id)
        .limit(limit)
        .offset(offset)
    )
    rows = db.scalars(stmt).all()
 
    return EventList(
        total=total or 0,
        items=[EventSummary.model_validate(row) for row in rows],
    )
