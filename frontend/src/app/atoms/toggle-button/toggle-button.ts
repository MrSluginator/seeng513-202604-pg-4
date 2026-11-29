import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
} from '@angular/core';
import { FormCheckboxControl } from '@angular/forms/signals';

@Component({
  selector: 'f-toggle-button',
  styleUrl: './toggle-button.css',
  templateUrl: './toggle-button.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToggleButton implements FormCheckboxControl {
  // Form-control contract: [formField] and [(checked)] both bind to these
  readonly checked = model(false);
  readonly touched = model(false);
  readonly disabled = input(false);

  readonly label = input<string>();

  // Keeps the existing template working
  protected readonly pressed = computed(() => this.checked());

  protected toggle(): void {
    if (this.disabled()) return;
    this.checked.set(!this.checked());
  }

  protected onTouched(): void {
    this.touched.set(true);
  }
}
