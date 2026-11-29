import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FormValueControl } from '@angular/forms/signals';
import { Range } from '../../../models/types';
import { RecurrencePattern, Time } from '../../../models/time.schema';
import { Slider, SliderValue } from '../../atoms/slider/slider';
// TODO: adjust this path to wherever MenuButton lives in your project
import { MenuButton, MenuOption } from '../menu-button/menu-button';

// ---- date helpers (all local time) ----
const DAY_MS = 86_400_000;
const startOfDay = (d: Date) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
/** Whole days from b to a, ignoring time of day (and DST's 23/25 hour days). */
const dayDiff = (a: Date, b: Date) =>
  Math.round((startOfDay(a).getTime() - startOfDay(b).getTime()) / DAY_MS);
const hoursOf = (d: Date) => d.getHours() + d.getMinutes() / 60;
/** `d`'s calendar day at `h` hours (e.g. 18.5 = 6:30 PM). */
const withHours = (d: Date, h: number) => {
  const r = startOfDay(d);
  r.setHours(Math.floor(h), Math.round((h % 1) * 60), 0, 0);
  return r;
};
const pad = (n: number) => String(n).padStart(2, '0');
const toDateInput = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromDateInput = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 23, 59, 59); // "until" is inclusive of that day
};

const dateFmt = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
});
const formatHour = (h: number) => {
  const d = withHours(new Date(2000, 0, 1), h);
  return d.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: d.getMinutes() ? '2-digit' : undefined,
  });
};

// ---- recurrence config ----
export type DetailKind = 'weekdays' | 'weeks' | 'months';
export type RecurrenceDetail = Record<DetailKind, number[]>;

const DETAIL_CHOICES: Record<
  DetailKind,
  { legend: string; options: { value: number; label: string }[] }
> = {
  weekdays: {
    legend: 'Repeat on',
    options: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(
      (label, i) => ({ value: i + 1, label }) // ISO: Monday = 1
    ),
  },
  weeks: {
    legend: 'Which weeks of the month',
    options: [
      { value: 1, label: '1st' },
      { value: 2, label: '2nd' },
      { value: 3, label: '3rd' },
      { value: 4, label: '4th' },
      { value: -1, label: 'Last' },
    ],
  },
  months: {
    legend: 'Which months',
    options: [
      'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
    ].map((label, i) => ({ value: i + 1, label })),
  },
};

/**
 * Which pickers each pattern shows. To add a pattern later, add it to the
 * schema and to `patternOptions`, then (if it needs a picker) list it here.
 * 'yearly' is already wired up for when it exists.
 */
const DETAILS_FOR: Record<string, DetailKind[]> = {
  weekly: ['weekdays'],
  monthly: ['weeks'],
  yearly: ['months'],
};

const NON_RECURRING = new Set<string>(['none', 'one-time']);

const EMPTY_TIME: Time = {
  start_time: null,
  end_time: null,
  recurrence_pattern: 'none',
  recurrence_end_date: null,
};

@Component({
  selector: 'f-datetime-input',
  imports: [FormsModule, Slider, MenuButton],
  templateUrl: './datetime-input.html',
  styleUrl: './datetime-input.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DatetimeInput implements FormValueControl<Time> {
  // Form-control contract: [formField]="form.time" or [(value)]
  readonly value = model<Time>(EMPTY_TIME);
  readonly touched = model(false);
  readonly disabled = input(false);

  /**
   * 'date': a slider over calendar days (a market that runs on certain dates).
   * 'time': a slider over the hours of one day (sunset, opening hours).
   *         The event is treated as a single day.
   * 'both': one of each.
   */
  readonly mode = input<'date' | 'time' | 'both'>('both');

  /** First day on the date slider, and how many days it spans. */
  readonly minDate = input<Date>(startOfDay(new Date()));
  readonly dateSpanDays = input(180);
  /** Time slider resolution in hours (0.25 = 15 minutes). */
  readonly timeStep = input(0.25);

  /**
   * Day, week and month picks for the recurrence. NOT part of Time: neither the
   * schema nor the API stores them yet. Bind with [(detail)] if you want them.
   */
  readonly detail = model<RecurrenceDetail>({
    weekdays: [],
    weeks: [],
    months: [],
  });

  protected readonly choices = DETAIL_CHOICES;
  protected readonly patternOptions: MenuOption<RecurrencePattern>[] = [
    { value: 'none', label: 'Does not repeat' },
    { value: 'one-time', label: 'One time' },
    { value: 'daily', label: 'Daily' },
    { value: 'weekly', label: 'Weekly' },
    { value: 'monthly', label: 'Monthly' },
  ];

  protected readonly showDates = computed(() => this.mode() !== 'time');
  protected readonly showTimes = computed(() => this.mode() !== 'date');

  private readonly start = computed(() => this.value().start_time);
  private readonly end = computed(() => this.value().end_time);

  /** Hours to use when there is no value yet (date-only events are all-day). */
  private readonly defaultHours = computed<Range<number>>(() =>
    this.mode() === 'date' ? [0, 23.98] : [9, 17]
  );

  // ---- slider positions ----
  protected readonly dateRange = computed<Range<number>>(() => {
    const max = this.dateSpanDays();
    const pos = (d: Date | null) =>
      d ? Math.min(max, Math.max(0, dayDiff(d, this.minDate()))) : 0;
    const s = this.start();
    return [pos(s), pos(this.end() ?? s)];
  });

  protected readonly timeRange = computed<Range<number>>(() => {
    const [ds, de] = this.defaultHours();
    const s = this.start();
    const e = this.end();
    return [s ? hoursOf(s) : ds, e ? hoursOf(e) : de];
  });

  // ---- readouts ----
  protected readonly dateText = computed(() => {
    const [s, e] = this.dateRange().map((n) => this.formatDay(n));
    return s === e ? s : `${s} → ${e}`;
  });
  protected readonly timeText = computed(() => {
    const [s, e] = this.timeRange();
    return `${formatHour(s)} → ${formatHour(e)}`;
  });

  /** Slider axis labels (arrow properties so they can be passed to the template). */
  protected readonly formatDay = (offset: number) =>
    dateFmt.format(addDays(this.minDate(), offset));
  protected readonly formatTime = (h: number) => formatHour(h);

  // ---- recurrence state ----
  protected readonly pattern = computed(() => this.value().recurrence_pattern);
  protected readonly isRecurring = computed(
    () => !NON_RECURRING.has(this.pattern())
  );
  protected readonly detailKinds = computed(
    () => DETAILS_FOR[this.pattern()] ?? []
  );
  protected readonly untilText = computed(() => {
    const d = this.value().recurrence_end_date;
    return d ? toDateInput(d) : '';
  });
  protected readonly untilMin = computed(() => {
    const s = this.start();
    return s ? toDateInput(s) : null;
  });

  // ---- handlers ----
  private patch(p: Partial<Time>): void {
    this.value.set({ ...this.value(), ...p });
    this.touched.set(true);
  }

  protected onDates(next: SliderValue): void {
    // The slider emits number | Range<number>; this one is always a range
    if (typeof next === 'number' || this.disabled()) return;
    const [ds, de] = this.defaultHours();
    const base = this.minDate();
    const s = this.start();
    const e = this.end();
    this.patch({
      // move the day, keep each end's time of day
      start_time: withHours(addDays(base, next[0]), s ? hoursOf(s) : ds),
      end_time: withHours(addDays(base, next[1]), e ? hoursOf(e) : de),
    });
  }

  protected onTimes(next: SliderValue): void {
    if (typeof next === 'number' || this.disabled()) return;
    const s = this.start() ?? this.minDate();
    const startDay = startOfDay(s);
    // 'time' mode is a single day; 'both' keeps the end date the user chose
    const endDay =
      this.mode() === 'both' ? startOfDay(this.end() ?? s) : startDay;
    this.patch({
      start_time: withHours(startDay, next[0]),
      end_time: withHours(endDay, next[1]),
    });
  }

  protected setPattern(p: RecurrencePattern): void {
    this.patch({
      recurrence_pattern: p,
      // a non-repeating event has no "repeats until" date
      ...(NON_RECURRING.has(p) ? { recurrence_end_date: null } : {}),
    });
  }

  protected onUntil(event: Event): void {
    const s = (event.target as HTMLInputElement).value;
    this.patch({ recurrence_end_date: s ? fromDateInput(s) : null });
  }

  protected isOn(kind: DetailKind, n: number): boolean {
    return this.detail()[kind].includes(n);
  }

  protected toggleDetail(kind: DetailKind, n: number): void {
    if (this.disabled()) return;
    const cur = this.detail();
    const list = cur[kind];
    this.detail.set({
      ...cur,
      [kind]: list.includes(n) ? list.filter((x) => x !== n) : [...list, n],
    });
    this.touched.set(true);
  }
}
