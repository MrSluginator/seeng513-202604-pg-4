import { z } from 'zod';

export const Spark = z.object({
  id: z.guid(),
  username: z.string(),
  spark_rating: z.int().nonnegative(),
});

export const SparkVote = z.object({
  amount: z.literal([1, -1]),
});

export const SparkGiven = z.object({
  spark_rating: z.int().nonnegative(),
});

export type Spark = z.infer<typeof Spark>;
export type SparkVote = z.infer<typeof SparkVote>;
export type SparkGiven = z.infer<typeof SparkGiven>;
