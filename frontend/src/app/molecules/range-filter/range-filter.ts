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

/** An object that holds the range under two keys, e.g. { price_min, price_max, currency }. */
export type RangeObject = Record<string, unknown>;

export type RangeFilterValue = Range<number> | RangeObject | null;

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

  readonly showToggle = input(true);

  /**
   * Object mode: bind the whole object (e.g. [formField]="form.price") and name
   * the two keys that hold the range. Other keys, like currency, are preserved.
   */
  readonly lowKey = input<string>();
  readonly highKey = input<string>();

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

  private readonly objectMode = computed(
    () => !!this.lowKey() && !!this.highKey()
  );

  /** On whenever there is a value, or always when there is no toggle. */
  protected readonly enabled = computed(
    () => !this.showToggle() || this.value() !== null
  );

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
    // Replaces writeValue: when the form sets a value, show it on the slider.
    // A null value leaves the last range in place, as before.
    effect(() => {
      const r = this.read(this.value());
      if (r) this.range.set(r);
    });
  }

  /** Pull [low, high] out of the value, whichever shape it has. */
  private read(v: RangeFilterValue): Range<number> | null {
    if (!v) return null;
    if (Array.isArray(v)) return [v[0], v[1]];
    const lk = this.lowKey();
    const hk = this.highKey();
    if (!lk || !hk) return null;
    return [Number(v[lk]), Number(v[hk])];
  }

  /** Build the new value from a range, keeping other keys in object mode. */
  private write(r: Range<number>): RangeFilterValue {
    const lk = this.lowKey();
    const hk = this.highKey();
    if (!lk || !hk) return r;
    const current = this.value();
    const rest = current && !Array.isArray(current) ? current : {};
    return { ...rest, [lk]: r[0], [hk]: r[1] };
  }

  protected handleToggle(next: boolean): void {
    if (this.disabled()) return;

    this.value.set(next ? this.write(this.range()) : null);
    this.touched.set(true);
  }

  protected handleSlide(next: SliderValue): void {
    // The slider emits number | Range<number>; this filter is always a range
    if (typeof next === 'number' || this.disabled()) return;

    this.range.set(next);
    if (this.enabled()) this.value.set(this.write(next));
    this.touched.set(true);
  }
}
