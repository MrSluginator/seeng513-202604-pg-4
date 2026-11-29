import { Event } from '../models/event.schema';
import { Tag } from '../models/tag.schema';

export function scoreEventRelevance(event: Event, rawQuery: string): number {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return 0;

  const title = event.title.toLowerCase();
  const summary = (event.summary ?? '').toLowerCase();
  const location = (event.location?.name ?? '').toLowerCase();
  const tagText = event.tags
    .map((t) => `${t.name} ${t.slug}`.toLowerCase())
    .join(' ');

  let score = 0;

  if (title === query) {
    score += 100;
  } else if (title.startsWith(query)) {
    score += 70;
  } else if (title.includes(query)) {
    score += 50;
  }

  if (tagText.includes(query)) score += 35;
  if (summary.includes(query)) score += 25;
  if (location.includes(query)) score += 20;

  const terms = query.split(/\s+/).filter(Boolean);
  if (terms.length > 1) {
    for (const term of terms) {
      if (title.includes(term)) score += 15;
      if (tagText.includes(term)) score += 10;
      if (summary.includes(term)) score += 6;
      if (location.includes(term)) score += 5;
    }
  }

  return score;
}

export function scoreTagRelevance(tag: Tag, rawQuery: string): number {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return 0;

  const name = tag.name.toLowerCase();
  const slug = (tag.slug ?? '').toLowerCase();

  let score = 0;

  if (name === query) {
    score += 100;
  } else if (name.startsWith(query)) {
    score += 70;
  } else if (name.includes(query)) {
    score += 50;
  }

  if (slug.includes(query)) score += 25;

  const terms = query.split(/\s+/).filter(Boolean);
  if (terms.length > 1) {
    for (const term of terms) {
      if (name.includes(term)) score += 15;
      if (slug.includes(term)) score += 6;
    }
  }

  return score;
}
