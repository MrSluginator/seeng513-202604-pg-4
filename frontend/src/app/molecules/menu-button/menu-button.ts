import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  model,
  output,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { FormValueControl } from '@angular/forms/signals';
import { Button } from '../../atoms/button/button';
import { Icon } from '../../atoms/icon/icon';
import { IconName } from '../../atoms/icon/icons';

export interface MenuOption<T = string> {
  value: T;
  label: string;
  icon?: IconName;
  disabled?: boolean;
}

@Component({
  selector: 'f-menu-button',
  imports: [Button, Icon],
  templateUrl: './menu-button.html',
  styleUrl: './menu-button.css',
  host: {
    '(document:pointerdown)': 'onDocumentPointerDown($event)',
  },
})
export class MenuButton<T = string> implements FormValueControl<T | null> {
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private injector = inject(Injector);

  private trigger = viewChild(Button, { read: ElementRef });
  private items = viewChildren<ElementRef<HTMLButtonElement>>('item');

  // Form-control contract: [(value)] and [formField] both bind to these
  readonly value = model<T | null>(null);
  readonly touched = model(false);
  readonly disabled = input(false);

  // Button passthrough
  text = input<string>();
  icon = computed<IconName>(() => (this.open() ? 'up' : 'down'));
  label = input<string>();

  // Menu
  options = input.required<MenuOption<T>[]>();
  align = input<'start' | 'end'>('start');

  /** Still fires on every pick, for existing (selected)="..." usages. */
  selected = output<T>();

  /** The option that matches the current value, or undefined if none. */
  readonly selectedOption = computed(() =>
    this.options().find((o) => o.value === this.value())
  );

  /** Label of the selected option, or undefined if nothing is selected. */
  readonly selectedLabel = computed(() => this.selectedOption()?.label);

  /** What the trigger button should show: the selection, else the placeholder text. */
  protected readonly triggerText = computed(
    () => this.selectedLabel() ?? this.text()
  );

  protected open = signal(false);

  protected toggle(): void {
    if (this.open()) {
      this.close();
    } else {
      this.openMenu();
    }
  }

  protected openMenu(event?: Event): void {
    if (this.disabled()) return;
    event?.preventDefault();
    this.open.set(true);
    afterNextRender(() => this.focusItem(0), { injector: this.injector });
  }

  protected close(returnFocus = false): void {
    this.open.set(false);
    this.touched.set(true);
    if (returnFocus) {
      this.trigger()?.nativeElement.querySelector('button')?.focus();
    }
  }

  protected select(option: MenuOption<T>): void {
    if (option.disabled) return;
    this.value.set(option.value);
    this.selected.emit(option.value);
    this.close(true);
  }

  protected onMenuKeydown(event: KeyboardEvent): void {
    const enabled = this.enabledItems();
    const current = enabled.indexOf(
      document.activeElement as HTMLButtonElement
    );

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        this.focusItem(current + 1 >= enabled.length ? 0 : current + 1);
        break;
      case 'ArrowUp':
        event.preventDefault();
        this.focusItem(current <= 0 ? enabled.length - 1 : current - 1);
        break;
      case 'Home':
        event.preventDefault();
        this.focusItem(0);
        break;
      case 'End':
        event.preventDefault();
        this.focusItem(enabled.length - 1);
        break;
      case 'Escape':
        event.preventDefault();
        this.close(true);
        break;
      case 'Tab':
        this.close();
        break;
    }
  }

  protected onDocumentPointerDown(event: PointerEvent): void {
    if (
      this.open() &&
      !this.host.nativeElement.contains(event.target as Node)
    ) {
      this.close();
    }
  }

  private enabledItems(): HTMLButtonElement[] {
    return this.items()
      .map((item) => item.nativeElement)
      .filter((el) => !el.disabled);
  }

  private focusItem(index: number): void {
    this.enabledItems()[index]?.focus();
  }
}
