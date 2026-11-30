"""Request and response shapes for signup, login and the current user."""

import re
import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

AccountType = Literal["standard", "organizer", "admin"]

SOCIAL_SITES = (
    "instagram",
    "twitter",
    "facebook",
    "tiktok",
    "youtube",
    "linkedin",
    "website",
)
WEB_URL = re.compile(r"https?://[^\s<>\"']+")


def _web_url(value: str, what: str, max_length: int) -> str:
    """Only plain http(s) links, so a javascript: or data: URL is never stored."""
    if len(value) > max_length or not WEB_URL.fullmatch(value):
        raise ValueError(
            f"{what} must be an http(s) link of at most {max_length} characters"
        )
    return value


class SignupRequest(BaseModel):
    username: str = Field(min_length=3, max_length=50, pattern=r"^[A-Za-z0-9_]+$")
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class RoleUpdate(BaseModel):
    account_type: AccountType


class SparkAdjustment(BaseModel):
    """An admin adding or removing sparks. The reason goes in the server log."""

    model_config = ConfigDict(extra="forbid")

    amount: int = Field(ge=-1000, le=1000)
    reason: str = Field(min_length=3, max_length=200)

    @field_validator("amount")
    @classmethod
    def not_zero(cls, value: int) -> int:
        if value == 0:
            raise ValueError("amount cannot be 0")
        return value

    @field_validator("reason")
    @classmethod
    def strip_reason(cls, value: str) -> str:
        value = value.strip()
        if len(value) < 3:
            raise ValueError("reason must be at least 3 characters")
        return value


class SparkSummary(BaseModel):
    """A user's spark total, safe to show to other users."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    username: str
    spark_rating: int


class UserMe(BaseModel):
    """The logged-in user's own account. Never includes the password hash."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    username: str
    email: str
    phone_number: str | None = None
    account_type: str
    spark_rating: int
    created_at: datetime
    profile_picture_url: str | None = None
    social_links: dict[str, str] = Field(default_factory=dict)


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserMe


class ProfileUpdate(BaseModel):
    """Details a user may change about themselves.

    Only these two fields are accepted, so account_type, email, spark_rating
    and the rest can't be changed here: sending them is a 422.
    """

    model_config = ConfigDict(extra="forbid")

    username: str | None = Field(
        None, min_length=3, max_length=50, pattern=r"^[A-Za-z0-9_]+$"
    )
    phone_number: str | None = Field(None, max_length=20)
    profile_picture_url: str | None = Field(None, max_length=500)
    social_links: dict[str, str] | None = None

    @field_validator("phone_number")
    @classmethod
    def check_phone(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        if value == "":
            return None
        if not re.fullmatch(r"[0-9+()\-. ]{7,20}", value):
            raise ValueError("phone_number must be 7-20 digits, spaces or + ( ) - .")
        return value

    @field_validator("profile_picture_url")
    @classmethod
    def check_picture(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        if value == "":
            return None
        return _web_url(value, "profile_picture_url", 500)

    @field_validator("social_links")
    @classmethod
    def check_links(cls, value: dict[str, str] | None) -> dict[str, str]:
        if value is None:
            return {}
        cleaned: dict[str, str] = {}
        for site, link in value.items():
            site = site.strip().lower()
            if site not in SOCIAL_SITES:
                raise ValueError(
                    f"social_links can only use: {', '.join(SOCIAL_SITES)}"
                )
            link = link.strip()
            if link == "":
                continue
            cleaned[site] = _web_url(link, f"social_links.{site}", 300)
        return cleaned


class PreferredTagsUpdate(BaseModel):
    """The full list of tags the user likes. It replaces the previous list."""

    model_config = ConfigDict(extra="forbid")

    tag_ids: list[uuid.UUID] = Field(max_length=50)


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    """The token from the reset link and the password to switch to."""

    model_config = ConfigDict(extra="forbid")

    token: str = Field(min_length=1, max_length=2000)
    new_password: str = Field(min_length=8, max_length=128)


class MessageResponse(BaseModel):
    message: str
