import { z } from 'zod';

export const HeatPoint = z.object({
  event_id: z.string(),
  title: z.string(),
  latitude: z.number(),
  longitude: z.number(),
  intensity: z.number().min(0).max(1),
  source: z.enum(['crowd', 'visits']),
  venue: z.string().nullable(),
});

export const HeatmapResponse = z.object({
  hour: z.number().int().min(0).max(23),
  day: z.number().int().min(0).max(6),
  generated_at: z.iso.datetime({ offset: true }).transform((s) => new Date(s)),
  points: z.array(HeatPoint),
});

export const HeatmapQuery = z.object({
  hour: z.number(),
  day: z.number().optional(),
  min_lat: z.number().optional(),
  max_lat: z.number().optional(),
  min_lng: z.number().optional(),
  max_lng: z.number().optional(),
  limit: z.number().optional(),
});

export type HeatPoint = z.infer<typeof HeatPoint>;
export type HeatmapResponse = z.infer<typeof HeatmapResponse>;
export type HeatmapQuery = z.infer<typeof HeatmapQuery>;
