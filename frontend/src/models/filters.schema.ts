import { z } from 'zod';
import { Location } from './location.schema';
import { Tag } from './tag.schema';
import { MenuOption } from '../app/molecules/menu-button/menu-button';
import { Category, CategoryModel } from './category.schema';

export const Sort = z.enum([
  'rating',
  'visits_count',
  'price',
  'start_time',
  'distance',
  'date',
  'title',
]);
export type Sort = z.infer<typeof Sort>;

export const SORT_OPTIONS: MenuOption<Sort>[] = [
  { value: 'rating', label: 'Rating' },
  { value: 'visits_count', label: 'Visits' },
  { value: 'price', label: 'Price' },
  { value: 'start_time', label: 'Start Time' },
  { value: 'distance', label: 'Distance from me' },
  { value: 'date', label: 'Date Posted' },
  { value: 'title', label: 'Title' },
];

export const FilterProps = z.object({
  sort: Sort.default('start_time'),
  sortDirection: z.enum(['asc', 'desc']).default('desc'),
  limit: z.number().int().min(1).max(100).default(20),
  offset: z.number().int().min(0).default(0),
  categories: CategoryModel.default(CategoryModel.parse({})),
  tags: z.array(Tag).default([]),
  locations: z.array(Location).default([]),
  timeRange: z.object({ start: z.date(), end: z.date() }).optional(),
  priceRange: z.object({ lowest: z.number(), highest: z.number() }).optional(),
  distanceRange: z
    .object({ nearest: z.number(), furthest: z.number() })
    .optional(),
  minRating: z.number().min(0).max(5).optional(),
  query: z.string().optional(),
});

export type FilterProps = z.infer<typeof FilterProps>;
export const DEFAULT_FILTERS = FilterProps.parse({});

export const EventQuery = FilterProps.transform((f) => {
  const hasLocations = f.locations.length > 0;
  // map categories to tags for now
  const categories: string[] = Category.options.filter(
    (cat) => f.categories[cat]
  );
  const tags: string[] = f.tags.map((t) => t.slug).concat(categories);
  return {
    sort: f.sort === 'distance' && !hasLocations ? 'start_time' : f.sort,
    order: f.sortDirection,
    limit: f.limit,
    offset: f.offset,
    q: f.query?.trim() || undefined,
    tag: tags.length ? tags : undefined,
    location: hasLocations
      ? f.locations.map((l) => `${l.latitude},${l.longitude}`)
      : undefined,
    starts_after: f.timeRange?.start.toISOString(),
    starts_before: f.timeRange?.end.toISOString(),
    price_min: f.priceRange?.lowest,
    max_price: f.priceRange?.highest,
    distance_min: hasLocations ? f.distanceRange?.nearest : undefined,
    distance_max: hasLocations ? f.distanceRange?.furthest : undefined,
    min_rating: f.minRating,
  };
});
export type EventQuery = z.infer<typeof EventQuery>;
