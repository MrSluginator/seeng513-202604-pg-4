import { Component, input } from '@angular/core';
import { CategoryWidget } from './category';
import { FieldTree } from '@angular/forms/signals';
import { Category, CategoryField, CategoryForm, CategoryModel } from '../../../models/category.schema';

@Component({
  selector: 'f-all-categories',
  imports: [CategoryWidget],
  templateUrl: './all-categories.html',
  host: { style: 'display: contents' },
})
export class AllCategories {
  form = input.required<CategoryForm>();

  protected categories = Category.options;
}
