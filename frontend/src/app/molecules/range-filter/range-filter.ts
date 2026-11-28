import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  linkedSignal,
  model,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FormValueControl } from '@angular/forms/signals';
import { Range } from '../../../models/types';
import { Slider, SliderValue } from '../../atoms/slider/slider';
import { TextInput } from '../../atoms/text-input/text-input';
import { ToggleButton } from '../../atoms/toggle-button/toggle-button';

export type RangeFilterValue = Range<number> | null;

@Component({
  selector: 'f-range-filter',
  imports: [FormsModule, Slider, TextInput, ToggleButton],
  templateUrl: './range-filter.html',
  styleUrl: './range-filter.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RangeFilter implements FormValueControl<RangeFilterValue> {
  // Form-control contract: [formField] and [(value)] both bind to these
  readonly value = model<RangeFilterValue>(null);
  readonly touched = model(false);
  readonly disabled = input(false);

  readonly lowLabel = input.required<string>();
  readonly highLabel = input.required<string>();
  readonly format = input.required<(value: number) => string>();

  // Slider config
  readonly rangeMin = input.required<number>();
  readonly rangeMax = input.required<number>();
  /** Range shown while the filter has no value (initially, and after a reset). */
  readonly defaultValue = input<Range<number>>();
  readonly step = input(1);
  readonly majorSteps = input(5);
  readonly minorSteps = input(4);
  readonly labelsPosition = input<'bottom' | 'top'>('bottom');
  readonly sliderLabel = input('Range');

  /** The filter is on whenever there is a value. */
  protected readonly enabled = computed(() => this.value() !== null);

  /** The range shown on the slider. It survives toggling the filter off. */
  protected readonly range = linkedSignal<Range<number>>(
    () => this.defaultValue() ?? [this.rangeMin(), this.rangeMax()]
  );

  /** The toggle and slider are inert when disabled or when the filter is off. */
  protected readonly inactive = computed(
    () => this.disabled() || !this.enabled()
  );

  protected readonly lowText = computed(() => this.format()(this.range()[0]));
  protected readonly highText = computed(() => this.format()(this.range()[1]));

  constructor() {
    // Replaces writeValue: when the form sets a range, show it on the slider.
    // A null value leaves the last range in place, as before.
    effect(() => {
      const v = this.value();
      if (v) this.range.set([v[0], v[1]]);
    });
  }

  protected handleToggle(next: boolean): void {
    if (this.disabled()) return;

    this.value.set(next ? this.range() : null);
    this.touched.set(true);
  }

  protected handleSlide(next: SliderValue): void {
    // The slider emits number | Range<number>; this filter is always a range
    if (typeof next === 'number' || this.disabled()) return;

    this.range.set(next);
    if (this.enabled()) this.value.set(next);
    this.touched.set(true);
  }
}
