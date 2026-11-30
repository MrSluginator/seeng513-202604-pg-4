import { z } from 'zod';

export const Review = z.object({
  id: z.guid(),
  event_id: z.guid(),
  user_id: z.guid(),
  username: z.string(),
  rating: z.number().int().min(1).max(5),
  content: z.string(),
  author_sparks: z.int().nullable(),
  author_avatar_url: z.url().nullable(),
  created_at: z.coerce.date(),
  updated_at: z.coerce.date(),
});

export const ReviewList = z.object({
  total: z.number().int().nonnegative(),
  items: z.array(Review),
});

export const ReviewRequest = z.object({
  rating: z.number(),
  content: z.string(),
});

export type Review = z.infer<typeof Review>;
export type ReviewList = z.infer<typeof ReviewList>;
export type ReviewRequest = z.infer<typeof ReviewRequest>;
