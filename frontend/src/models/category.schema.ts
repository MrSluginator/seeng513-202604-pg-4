import { Field, FieldState, FieldTree } from '@angular/forms/signals';
import { z } from 'zod';

export const Category = z.enum([
  'food',
  'sights',
  'events',
  'activities',
  'nightlife',
  'other',
]);

export const CategoryModel = z.object({
  food: z.boolean().default(false),
  sights: z.boolean().default(false),
  events: z.boolean().default(false),
  activities: z.boolean().default(false),
  nightlife: z.boolean().default(false),
  other: z.boolean().default(false),
});

export type Category = z.infer<typeof Category>;
export type CategoryModel = z.infer<typeof CategoryModel>;
export type CategoryForm = FieldTree<CategoryModel, string, 'writable'>;
export type CategoryField = Field<boolean, string | number>;
