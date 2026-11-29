"""Run the scraper by hand or from a scheduled job.

--sitemap reads a site's sitemap.xml, picks the pages whose address starts with

--prefix (newest first when the sitemap says when each changed), and reads each
one that has not been saved before. At most --max-pages new pages are fetched
per run, so run it again to carry on.

--dry-run fetches and reads a page and prints what it would save, without
touching the database.

The exit code is 1 if any source could not be fetched, so a scheduled pipeline
shows as failed.
"""

import argparse
import sys

from db.database import SessionLocal

from .fetch import Fetcher, FetchError, RateLimited
from .ingest import is_known, process_pending, store_empty_page, store_raw
from .normalize import to_event_fields
from .parse import PARSERS, parse_sitemap
from .sources import SOURCES, Source


def parse_args(argv=None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--url", help="scrape this one address instead of sources.py")
    parser.add_argument("--method", choices=sorted(PARSERS), default="jsonld")
    parser.add_argument("--dry-run", action="store_true", help="show, don't save")
    parser.add_argument("--process-only", action="store_true")
    parser.add_argument("--sitemap", help="crawl the pages listed in this sitemap.xml")
    parser.add_argument("--prefix", default="", help="only pages starting with this")
    parser.add_argument("--max-pages", type=int, default=50, help="new pages per run")
    parser.add_argument("--limit", type=int, help="convert at most this many records")
    return parser.parse_args(argv)


def show(source: Source, listings: list[dict]) -> None:
    print(f"{source.name}: found {len(listings)} listing(s)")
    for raw in listings[:10]:
        try:
            fields = to_event_fields(raw, source.method)
        except ValueError as error:
            print(f"  would fail: {error}")
        else:
            print(f"  {fields['title']} | {fields['start_time']:%Y-%m-%d %H:%M} UTC")


def scrape(sources, session, fetcher, dry_run=False) -> int:
    """Fetch and save every source. Returns how many could not be fetched."""
    failures = 0
    for source in sources:
        try:
            listings = PARSERS[source.method](fetcher.get(source.url))
        except FetchError as error:
            print(f"failed  {source.name}: {error}")
            failures += 1
            continue
        if dry_run:
            show(source, listings)
            continue
        stored = store_raw(session, source.url, source.method, listings)
        print(
            f"{source.name}: {stored.new} new, " f"{stored.already_known} already saved"
        )
    return failures


def crawl(
    session, fetcher, sitemap_url, prefix, method, max_pages, dry_run=False
) -> int:
    """Read pages listed in a sitemap. Returns how many could not be fetched."""
    try:
        pages = parse_sitemap(fetcher.get(sitemap_url))
    except FetchError as error:
        print(f"failed  {sitemap_url}: {error}")
        return 1

    pages = [
        (url, seen) for url, seen in pages if url.startswith(prefix) and url != prefix
    ]
    # Newest first; pages with no date go last (the sort is stable).
    pages.sort(key=lambda page: page[1] or "", reverse=True)
    pages.sort(key=lambda page: page[1] is None)

    failures = new = empty = fetched = 0
    for url, _ in pages:
        if fetched >= max_pages:
            break
        if is_known(session, url):
            continue
        fetched += 1
        try:
            listings = PARSERS[method](fetcher.get(url))
        except RateLimited as error:
            print(f"failed {url}: {error}")
            print("stopping: the site asked us to slow down. Try again later.")
            failures += 1
            break
        except FetchError as error:
            print(f"failed  {url}: {error}")
            failures += 1
            continue
        if dry_run:
            show(Source(url, url, method), listings)
        elif not listings:
            store_empty_page(session, url, method, "no event data on the page")
            empty += 1
        else:
            listings[0]["_page_url"] = url
            new += store_raw(session, url, method, listings).new
    if not dry_run:
        print(
            f"crawl: {len(pages)} page(s) listed, {fetched} fetched, "
            f"{new} new listing(s), {empty} without events"
        )
    return failures


def main(argv=None) -> int:
    args = parse_args(argv)
    sources = [Source(args.url, args.url, args.method)] if args.url else SOURCES
    if args.sitemap:
        sources = []
    if not sources and not args.sitemap and not args.process_only:
        print("No sources. Add some to scraper/sources.py or pass --url.")
        return 1

    failures = 0
    with SessionLocal() as session:
        if not args.process_only:
            fetcher = Fetcher()
            failures = scrape(sources, session, fetcher, args.dry_run)
            if args.sitemap:
                failures += crawl(
                    session,
                    fetcher,
                    args.sitemap,
                    args.prefix,
                    args.method,
                    args.max_pages,
                    args.dry_run,
                )
        if not args.dry_run:
            done = process_pending(session, limit=args.limit)
            print(
                f"events: {done.processed} created, "
                f"{done.skipped} skipped (already over), {done.failed} failed"
            )
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
