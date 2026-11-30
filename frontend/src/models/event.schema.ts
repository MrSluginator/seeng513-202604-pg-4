import { Patch } from './../utils/format';
import { z } from 'zod';
import { Location } from './location.schema';
import { Time } from './time.schema';
import { Photo, PhotoUpload } from './photo.schema';
import { Tag } from './tag.schema';
import { Decimal } from './types';
import { Price } from './price.schema';
import { Category, CategoryModel } from './category.schema';

const processEvent = (raw: Record<string, unknown>) => {
  if (typeof raw !== 'object' || raw === null) return raw;
  const {
    location_name,
    latitude,
    longitude,
    start_time,
    end_time,
    recurrence_pattern,
    recurrence_end_date,
    price_min,
    price_max,
    currency,
    ...rest
  } = raw;
  return {
    ...rest,
    location: {
      name: location_name,
      latitude: latitude,
      longitude: longitude,
    },
    time: {
      start_time: start_time,
      end_time: end_time,
      recurrence_pattern: recurrence_pattern,
      recurrence_end_date: recurrence_end_date,
    },
    price: {
      price_min: price_min,
      price_max: price_max,
      currency: currency,
    },
  };
};

const flattenEvent = (data: z.infer<typeof EventForm>) => {
  const { time, price, location, tags, photos, ...rest } = data;
  return {
    ...rest,
    start_time: time?.start_time ?? null,
    end_time: time?.end_time ?? null,
    recurrence_pattern: time?.recurrence_pattern ?? 'none',
    recurrence_end_date: time?.recurrence_end_date ?? null,

    price_min: price?.price_min ?? null,
    price_max: price?.price_max ?? null,
    currency: price?.currency ?? 'CAD',

    location_name: location?.name ?? null,
    latitude: location?.latitude ?? null,
    longitude: location?.longitude ?? null,

    tag_ids: tags.map((t) => t.id),
    photo_urls: photos.map((p) => p.url),
  };
};

const EventBase = z.object({
  id: z.guid(),

  title: z.string().max(255),
  summary: z.string().max(255).nullable(),

  time: Time.nullable(),
  price: Price.nullable(),
  location: Location.nullable(),

  visits_count: z.number().int().nonnegative(),
  review_count: z.number().int().nonnegative(),
  rating: Decimal.pipe(z.number().min(0).max(5)).nullable(),

  creator_id: z.guid().nullable(),
  creator_username: z.string().nullable(),
  creator_avatar_url: z.url().nullable(),
  photos: z.array(Photo),
  tags: z.array(Tag),

  is_saved: z.boolean().optional(),
});

const EventDetailBase = EventBase.extend({
  description: z.string().nullable(),
  crowd_by_hour: z.record(z.string(), z.any()),
  shares_count: z.number().int().nonnegative(),
  created_at: z.coerce.date(),
  updated_at: z.coerce.date(),
});

export const Event = z.preprocess(processEvent, EventBase);
export const EventDetail = z.preprocess(processEvent, EventDetailBase);
export const EventList = z.object({
  total: z.number().int(),
  items: z.array(Event),
});

export const EventForm = z.object({
  title: z.string().min(1).max(255),
  summary: z.string().max(255),
  description: z.string(),
  time: Time,
  price: Price,
  location: Location,
  tags: z.array(Tag),
  photos: z.array(PhotoUpload).min(1).max(10),
  categories: CategoryModel,
});

export const EventCreate = EventForm.transform(flattenEvent);

export type Event = z.infer<typeof Event>;
export type EventDetail = z.infer<typeof EventDetail>;
export type EventList = z.infer<typeof EventList>;
export type EventForm = z.infer<typeof EventForm>;
export type EventCreate = z.infer<typeof EventCreate>;
export type EventUpdate = Patch<EventCreate>;
