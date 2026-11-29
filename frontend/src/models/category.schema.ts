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
  food: z.boolean(),
  sights: z.boolean(),
  events: z.boolean(),
  activities: z.boolean(),
  nightlife: z.boolean(),
  other: z.boolean(),
});

export type Category = z.infer<typeof Category>;
export type CategoryModel = z.infer<typeof CategoryModel>;
export type CategoryForm = FieldTree<CategoryModel, string, 'writable'>;
export type CategoryField = Field<boolean, string | number>;
