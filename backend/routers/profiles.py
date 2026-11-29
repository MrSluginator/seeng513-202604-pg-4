"""what one signed-in user may see about another."""

import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from db.database import get_db
from db.models.event import Event
from db.models.review import Review
from db.models.user import User
from db.models.user_settings import UserSettings
from deps import ORGANIZER, get_current_user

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
