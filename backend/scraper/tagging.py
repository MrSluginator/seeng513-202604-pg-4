"""Pick tags for a scraped event from the tags that already exist."""

import re

from sqlalchemy import select
from sqlalchemy.orm import Session

from db.models.tag import Tag

MAX_TAGS = 4

KEYWORDS: dict[str, list[str]] = {
    "music": [
        "concert",
        "live music",
        "band",
        "jazz",
        "choir",
        "symphony",
        "orchestra",
        "singer",
        "songwriter",
        "dj",
        "carols",
    ],
    "food-drink": [
        "dinner",
        "brunch",
        "tasting",
        "culinary",
        "restaurant",
        "chef",
        "brewery",
        "wine",
        "beer",
        "cocktail",
        "food truck",
        "cider",
        "baking",
    ],
    "nightlife": [
        "nightclub",
        "club night",
        "after party",
        "late night",
        "dj",
        "19+",
    ],
    "arts-culture": [
        "art",
        "gallery",
        "exhibit",
        "exhibition",
        "artist",
        "painting",
        "sculpture",
        "theatre",
        "theater",
        "museum",
        "ballet",
        "dance",
        "opera",
        "film",
        "culture",
        "cultural",
        "heritage",
        "comedy",
    ],
    "outdoors": [
        "outdoor",
        "hike",
        "hiking",
        "trail",
        "skating",
        "ski",
        "snowshoe",
        "toboggan",
        "winter lights",
        "camping",
    ],
    "tech-networking": [
        "tech",
        "technology",
        "networking",
        "startup",
        "hackathon",
        "conference",
        "meetup",
        "coding",
        "developer",
        "ai",
    ],
    "sports-fitness": [
        "hockey",
        "football",
        "soccer",
        "basketball",
        "baseball",
        "curling",
        "marathon",
        "5k",
        "10k",
        "yoga",
        "fitness",
        "tournament",
        "workout",
    ],
    "markets": [
        "market",
        "bazaar",
        "craft sale",
        "vendors",
        "artisan",
        "flea",
    ],
}


def _mentions(text: str, word: str) -> bool:
    return re.search(rf"\b{re.escape(word)}s?\b", text) is not None


def pick_tags(session: Session, text: str) -> list[Tag]:
    """Up to MAX_TAGS existing tags that fit the text, in name order."""
    text = text.lower()
    chosen = []
    for tag in session.scalars(select(Tag).order_by(Tag.name)).all():
        words = {tag.name.lower(), tag.slug.replace("-", " ").lower()}
        words.update(KEYWORDS.get(tag.slug.lower(), []))
        if any(_mentions(text, word) for word in words):
            chosen.append(tag)
        if len(chosen) == MAX_TAGS:
            break
    return chosen
