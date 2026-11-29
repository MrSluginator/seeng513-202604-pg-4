import { z } from 'zod';

export const RecurrencePattern = z.literal([
  'none',
  'one-time',
  'daily',
  'weekly',
  'monthly',
]);

export const Time = z.object({
  start_time: z.coerce.date().nullable(),
  end_time: z.coerce.date().nullable(),
  // only available in event detail
  recurrence_pattern: RecurrencePattern.default('none'),
  recurrence_end_date: z.coerce.date().nullable().optional(),
});

export type RecurrencePattern = z.infer<typeof RecurrencePattern>;
export type Time = z.infer<typeof Time>;
