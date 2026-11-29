import { z } from 'zod';

export const Time = z.object({
  start_time: z.date().nullable(),
  end_time: z.date().nullable(),
  // only available in event detail
  recurrence_pattern: z.string().optional(),
  recurrence_end_date: z.date().nullable().optional(),
});

export type Time = z.infer<typeof Time>;
