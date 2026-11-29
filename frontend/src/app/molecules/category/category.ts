import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { Widget } from '../../atoms/widget/widget';
import { IconName } from '../../atoms/icon/icons';
import { ColorGroup } from '../../../models/types';
import {
  Category,
  CategoryField,
  CategoryForm,
} from '../../../models/category.schema';
import { FieldState } from '@angular/forms/signals';

export interface CategoryConfig {
  text: string;
  icon: IconName;
  color: ColorGroup;
}

export const CATEGORY_CONFIG = {
  food: { text: 'Food', icon: 'food', color: 'p' },
  sights: { text: 'Sights', icon: 'sun', color: 'o' },
  events: { text: 'Events', icon: 'event', color: 'b' },
  activities: { text: 'Activities', icon: 'park', color: 'g' },
  nightlife: { text: 'Nightlife', icon: 'wine', color: 's' },
  other: { text: 'Exciting', icon: 'load', color: 'y' },
} satisfies Record<string, CategoryConfig>;

@Component({
  selector: 'f-category',
  imports: [Widget, ReactiveFormsModule],
  templateUrl: './category.html',
  styleUrl: './category.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CategoryWidget {
  category = input.required<Category>();
  field = input.required<CategoryField>();
  config = computed(() => CATEGORY_CONFIG[this.category()]);
}
