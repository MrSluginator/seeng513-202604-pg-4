import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
} from '@angular/core';
import { FormValueControl } from '@angular/forms/signals';

import { Icon } from '../icon/icon';
import { IconName } from '../icon/icons';

export type IconPosition = 'left' | 'right' | 'top' | 'bottom';

@Component({
  imports: [Icon],
  selector: 'f-widget',
  styleUrl: './widget.css',
  templateUrl: './widget.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Widget implements FormValueControl<boolean> {
  text = input<string>();
  icon = input<IconName>();
  iconPosition = input<IconPosition>('right');
  label = input<string>();
  toggleable = input(true);

  // Signal Forms control contract
  value = model(false);
  disabled = model(false);

  protected bigget = computed(
    () => ['top', 'bottom'].includes(this.iconPosition())
  );

  protected iconFirst = computed(
    () => ['top', 'left'].includes(this.iconPosition())
  );

  protected toggle(): void {
    if (!this.toggleable() || this.disabled()) return;

    this.value.update(value => !value);
  }
}
