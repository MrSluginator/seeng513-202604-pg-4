import { HttpParams } from '@angular/common/http';
import { Price } from '../models/price.schema';
import { Time } from '../models/time.schema';
import { Range } from '../models/types';

const timeFormatter = new Intl.DateTimeFormat('en-US', {
  hour: 'numeric',
  minute: '2-digit',
});

export function number2Time(time: number): Date {
  const date = new Date();
  date.setHours(Math.floor(time));
  date.setMinutes((time - Math.floor(time)) * 60);
  return date;
}

export function range2Time(range: Range<number>): Time {
  return {
    start_time: number2Time(range[0]),
    end_time: number2Time(range[1]),
    recurrence_pattern: 'none',
  };
}

export function range2Price(range: Range<number>): Price {
  return {
    price_min: range[0],
    price_max: range[1],
    currency: 'CAD',
  };
}

export function formatTime(date: Date): string {
  return timeFormatter.format(date);
}

export function formatTimeRange(time: Time): string {
  if (time.start_time === null && time.end_time === null) return 'Invalid time';
  if (time.start_time === null)
    return timeFormatter.format(time.end_time as Date);
  if (time.end_time === null) return timeFormatter.format(time.start_time);
  return `${timeFormatter.format(time.start_time)} - ${timeFormatter.format(time.end_time)}`;
}

export function formatNumber(reviews: number): string {
  if (reviews < 1000) return `${reviews}`;
  if (reviews < 1_000_000) return `${(reviews / 1000).toFixed(1)}K`;
  return `${(reviews / 1_000_000).toFixed(1)}M`;
}

export type Patch<T> = { [K in keyof T]?: NonNullable<T[K]> };

const same = (a: unknown, b: unknown) =>
  a === b || JSON.stringify(a) === JSON.stringify(b);

export function toPatch<T extends object>(
  value: T,
  initial?: Partial<T> | null
): Patch<T> {
  const patch: Patch<T> = {};

  for (const key of Object.keys(value) as (keyof T)[]) {
    const next = value[key];
    if (next === null || next === undefined) continue;
    if (initial && same(initial[key], next)) continue;

    patch[key] = next as NonNullable<T[typeof key]>;
  }

  return patch;
}

export function toHttpParams(values: Record<string, unknown>): HttpParams {
  let params = new HttpParams();

  for (const [key, value] of Object.entries(values)) {
    if (value == null) continue;

    if (Array.isArray(value)) {
      for (const item of value) {
        params = params.append(key, serializeParam(item));
      }
    } else {
      params = params.set(key, serializeParam(value));
    }
  }

  return params;
}

// Handle other types wwhen they come up, i'm sure theres something that already does this but idgaf
function serializeParam(value: unknown): string {
  if (value instanceof Date) {
    return value.toISOString();
  }

  return String(value);
}
