import { Component, input } from '@angular/core';
import { CategoryWidget } from './category';
import { Category, CategoryForm } from '../../../models/category.schema';
import { ReactiveFormsModule } from '@angular/forms';

@Component({
  selector: 'f-all-categories',
  imports: [CategoryWidget, ReactiveFormsModule],
  templateUrl: './all-categories.html',
  host: { style: 'display: contents' },
})
export class AllCategories {
  form = input.required<CategoryForm>();

  protected categories = Category.options;
}
