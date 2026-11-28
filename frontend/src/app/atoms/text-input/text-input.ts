import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
  output,
} from '@angular/core';
import { FormValueControl, ValidationError } from '@angular/forms/signals';
import { Icon } from '../icon/icon';
import { IconName } from '../icon/icons';

let nextId = 0;

@Component({
  imports: [Icon],
  selector: 'f-text-input',
  styleUrl: './text-input.css',
  templateUrl: './text-input.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TextInput implements FormValueControl<string | null> {
  // Form-control contract. [formField] sets these, and [(value)] works too.
  readonly value = model<string | null>(null);
  readonly touched = model(false);
  readonly disabled = input(false);
  readonly readonly = input(false);
  readonly errors = input<readonly ValidationError.WithOptionalFieldTree[]>([]);

  // Your existing inputs
  label = input<string>();
  placeholder = input<string>();
  icon = input<IconName>();
  iconPosition = input<'left' | 'right'>('right');
  iconLabel = input<string>();
  iconClicked = output<void>();
  id = input<string>(`f-text-input-${nextId++}`);
  type = input<string>('text');
  autocomplete = input<string>();
  error = input<string | null>(); // manual override
  showError = input<boolean>(true);

  // An explicit [error] wins; otherwise show the first form error once touched
  protected displayError = computed(
    () =>
      this.error() ??
      (this.touched() ? this.errors()[0]?.message : null) ??
      null
  );
  protected errorId = computed(() => `${this.id()}-error`);

  protected handleInput(event: Event): void {
    this.value.set((event.target as HTMLInputElement).value);
  }

  protected onTouched(): void {
    this.touched.set(true);
  }
}
