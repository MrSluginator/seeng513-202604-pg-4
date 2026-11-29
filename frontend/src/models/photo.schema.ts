import { z } from 'zod';

export const Photo = z.object({
  id: z.guid(),
  url: z.string(),
  is_cover: z.boolean(),
  display_order: z.number().int(),
});

export const PhotoUpload = z.object({
  id: z.guid(),
  file: z.file(),
  url: z.string(),
  is_cover: z.boolean().default(false),
})

export type Photo = z.infer<typeof Photo>;
export type PhotoUpload = z.infer<typeof PhotoUpload>;
