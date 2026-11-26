"""Event ingestion scraper, pulls public event listings into Flare.
 
Run it with ``python -m scraper.run`` (see scraper/run.py). It works in two steps:
 
1. Fetch each source and save every listing it finds, untouched, in the
   ``scraped_events`` table with status ``pending``.
2. Turn each pending record into a real event, or mark it ``failed`` or
   ``skipped`` with the reason.
"""