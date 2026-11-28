"""Download pages politely, obey robots.txt, say who we are, and go slowly."""

import os
import time
import urllib.robotparser
from urllib.parse import urlsplit

import httpx

USER_AGENT = os.getenv("SCRAPER_USER_AGENT", "FlareEventBot/1.0 (student project)")
TIMEOUT_SECONDS = 20.0
MAX_BYTES = 2_000_000  # refuse anything bigger than 2 MB
MAX_WAIT_SECONDS = 60


class FetchError(Exception):
    """A page could not be fetched, or we are not allowed to fetch it."""


class RateLimited(FetchError):
    """The site said "too many requests" (HTTP 429)"""


def _default_delay() -> float:
    try:
        return float(os.getenv("SCRAPER_DELAY_SECONDS", "2"))
    except ValueError:
        return 2.0


def _retry_wait(response: httpx.Response) -> float:
    """How long the site asked us to wait (Retry-After seconds), within limits."""
    try:
        asked = float(response.headers.get("Retry-After", ""))
    except ValueError:
        asked = 30.0
    return min(max(asked, 5.0), MAX_WAIT_SECONDS)


class Fetcher:
    """Fetches pages one at a time, with a pause between requests."""

    def __init__(self, client=None, delay=None, sleep=time.sleep, clock=time.monotonic):
        self.client = client or httpx.Client(
            headers={"User-Agent": USER_AGENT},
            timeout=TIMEOUT_SECONDS,
            follow_redirects=True,
        )
        self.delay = _default_delay() if delay is None else delay
        self._sleep = sleep
        self._clock = clock
        self._robots: dict[str, urllib.robotparser.RobotFileParser] = {}
        self._last_request: float | None = None

    def _request(self, url: str) -> httpx.Response:
        if self._last_request is not None:
            remaining = self.delay - (self._clock() - self._last_request)
            if remaining > 0:
                self._sleep(remaining)
        self._last_request = self._clock()
        try:
            return self.client.get(url)
        except httpx.HTTPError as error:
            raise FetchError(
                f"could not reach {url} ({type(error).__name__})"
            ) from None

    def _rules(self, url: str) -> urllib.robotparser.RobotFileParser:
        parts = urlsplit(url)
        origin = f"{parts.scheme}://{parts.netloc}"
        if origin not in self._robots:
            rules = urllib.robotparser.RobotFileParser()
            try:
                response = self._request(f"{origin}/robots.txt")
            except FetchError:
                rules.disallow_all = True  # can't read the rules: stay away
            else:
                code = response.status_code
                if code == 200:
                    rules.parse(response.text.splitlines())
                elif 400 <= code < 500 and code != 429:
                    rules.allow_all = True  # no robots.txt: nothing is forbidden
                else:
                    rules.disallow_all = True  # server trouble: stay away
            self._robots[origin] = rules
        return self._robots[origin]

    def allowed(self, url: str) -> bool:
        return self._rules(url).can_fetch(USER_AGENT, url)

    def get(self, url: str) -> str:
        """The text of a page. Raises FetchError if it is not allowed or fails."""
        if urlsplit(url).scheme not in ("http", "https"):
            raise FetchError(f"{url} is not an http or https address")
        if not self.allowed(url):
            raise FetchError(f"robots.txt does not allow fetching {url}")
        response = self._request(url)
        if response.status_code == 429:
            self._sleep(_retry_wait(response))
            response = self._request(url)
            if response.status_code == 429:
                raise RateLimited(f"{url} answered HTTP 429 (too many requests)")
        if response.status_code >= 400:
            raise FetchError(f"{url} answered HTTP {response.status_code}")
        if len(response.content) > MAX_BYTES:
            raise FetchError(f"{url} is larger than {MAX_BYTES} bytes")
        return response.text
