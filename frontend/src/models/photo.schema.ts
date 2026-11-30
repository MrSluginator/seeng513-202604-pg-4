import { z } from 'zod';

export const Photo = z.object({
  id: z.guid(),
  url: z.string(),
  is_cover: z.boolean(),
  display_order: z.number().int(),
});

export const PhotoUpload = z.object({
  url: z.string(),
  is_cover: z.boolean().default(false),
});

export const PhotoFile = z.object({
  file: z.file(),
  url: z.url(),
});

export type Photo = z.infer<typeof Photo>;
export type PhotoUpload = z.infer<typeof PhotoUpload>;
export type PhotoFile = z.infer<typeof PhotoFile>;
