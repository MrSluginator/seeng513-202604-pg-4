"""The logged-in user's own account."""

import logging
import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from auth_schemas import PreferredTagsUpdate, ProfileUpdate, SparkSummary, UserMe
from db.database import get_db
from db.models.tag import Tag
from db.models.user import User
from db.models.user_preferred_tag import UserPreferredTag
from db.models.user_settings import UserSettings
from deps import get_current_user
from schemas import TagSummary

logger = logging.getLogger("flare.users")
router = APIRouter(tags=["users"])
SETTINGS_FIELDS = ("profile_picture_url", "social_links")


def _me(db: Session, user: User) -> UserMe:
    """The account plus the profile details kept in user_settings."""
    me = UserMe.model_validate(user)
    settings = db.get(UserSettings, user.id)
    if settings is not None:
        me.profile_picture_url = settings.profile_picture_url
        me.social_links = {
            k: v for k, v in (settings.social_links or {}).items() if isinstance(v, str)
        }
    return me


@router.get("/me", response_model=UserMe)
def read_me(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> UserMe:
    return _me(db, user)


@router.get("/users/{user_id}/sparks", response_model=SparkSummary)
def read_user_sparks(
    user_id: uuid.UUID,
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SparkSummary:
    """Another user's spark total (for showing next to an organizer or reviewer)."""
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")
    return SparkSummary.model_validate(user)


@router.patch("/me", response_model=UserMe)
def update_me(
    payload: ProfileUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserMe:
    """Change your username or phone number. Send only what you want to change."""
    changes = payload.model_dump(exclude_unset=True)
    changed_fields = list(changes)

    if "username" in changes:
        if changes["username"] is None:
            raise HTTPException(status_code=422, detail="username cannot be null")
        taken = db.scalar(
            select(User.id).where(
                func.lower(User.username) == changes["username"].lower(),
                User.id != user.id,
            )
        )
        if taken is not None:
            raise HTTPException(status_code=409, detail="Username already in use")

    setting_changes = {n: changes.pop(n) for n in SETTINGS_FIELDS if n in changes}

    for name, value in changes.items():
        setattr(user, name, value)

    if setting_changes:
        settings = db.get(UserSettings, user.id)
        if settings is None:
            settings = UserSettings(user_id=user.id)
            db.add(settings)
        for name, value in setting_changes.items():
            setattr(settings, name, value)

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Username already in use")
    db.refresh(user)
    logger.info("profile updated: user=%s fields=%s", user.id, ",".join(changed_fields))
    return _me(db, user)


def _preferred_tags(db: Session, user: User) -> list[TagSummary]:
    rows = db.scalars(
        select(Tag)
        .join(UserPreferredTag, UserPreferredTag.tag_id == Tag.id)
        .where(UserPreferredTag.user_id == user.id)
        .order_by(Tag.name, Tag.id)
    ).all()
    return [TagSummary.model_validate(row) for row in rows]


@router.get("/me/preferred-tags", response_model=list[TagSummary])
def read_preferred_tags(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[TagSummary]:
    return _preferred_tags(db, user)


@router.put("/me/preferred-tags", response_model=list[TagSummary])
def replace_preferred_tags(
    payload: PreferredTagsUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[TagSummary]:
    """Set the tags you like. The list you send replaces the old one."""
    wanted = set(payload.tag_ids)
    if wanted:
        found = set(db.scalars(select(Tag.id).where(Tag.id.in_(wanted))))
        if found != wanted:
            raise HTTPException(
                status_code=422, detail="One or more tag_ids do not exist"
            )

    current = set(
        db.scalars(
            select(UserPreferredTag.tag_id).where(UserPreferredTag.user_id == user.id)
        )
    )
    for tag_id in current - wanted:
        db.execute(
            delete(UserPreferredTag).where(
                UserPreferredTag.user_id == user.id,
                UserPreferredTag.tag_id == tag_id,
            )
        )
    for tag_id in wanted - current:
        db.add(UserPreferredTag(user_id=user.id, tag_id=tag_id))
    db.commit()
    return _preferred_tags(db, user)
