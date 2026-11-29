import {
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import type { HeatmapResponse } from '../../../models/heatmap.schema';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup } from '@angular/forms';
import type * as L from 'leaflet';
import { EventCard } from '../../components/event-card/event-card';
import {
  DEFAULT_CENTER,
  EventMap,
  MappedEvent,
  toMappedEvents,
} from '../../components/event-map/event-map';
import { formatTime, number2Time } from '../../../utils/format';
import { AllCategories } from '../../molecules/category/all-categories';
import { FilterButton } from '../../molecules/filter-button/filter-button';
import { TimeSlider } from '../../molecules/time-slider/time-slider';
import {
  categoriesList,
  CategoryForm,
  CategoryName,
} from '../../molecules/category/categories';
import { AuthService } from '../../services/auth-service';
import { EventService } from '../../services/event-service';
import { FilterService } from '../../services/filter-service';

@Component({
  imports: [EventCard, AllCategories, FilterButton, TimeSlider, EventMap],
  selector: 'f-heat-map',
  styleUrl: './heat-map.css',
  templateUrl: './heat-map.html',
})
export class HeatMap {
  private readonly auth = inject(AuthService);
  private readonly eventApi = inject(EventService);
  private readonly filterSvc = inject(FilterService);

  private readonly eventMap = viewChild(EventMap);
  private readonly sidebarList =
    viewChild<ElementRef<HTMLDivElement>>('sidebarList');

  protected readonly viewBounds = signal<L.LatLngBounds | null>(null);
  protected readonly selectedEventId = signal<string | null>(null);

  protected readonly selectedHour = signal<number>(new Date().getHours());
  protected readonly formattedSelectedHour = computed(() =>
    formatTime(number2Time(this.selectedHour()))
  );

  private readonly effectiveFilters = computed(() => {
    const f = this.filterSvc.filters();
    const needsLocation = Boolean(f.distanceRange) || f.sort === 'distance';
    if (!needsLocation || f.locations.length > 0) return f;

    const center = this.eventMap()?.getCenter();
    const latitude = center?.lat ?? DEFAULT_CENTER[0];
    const longitude = center?.lng ?? DEFAULT_CENTER[1];
    return {
      ...f,
      locations: [{ name: 'Map center', latitude, longitude }],
    };
  });

  private readonly hasActiveFilters = computed(() => {
    const f = this.filterSvc.filters();
    return Boolean(this.filterSvc.activeCount() > 0 || f.query?.trim());
  });

  protected readonly feed = this.eventApi.listEvents(this.effectiveFilters);
  protected readonly heatmap = this.eventApi.getHeatmap(() => ({
    hour: this.selectedHour(),
    limit: 500,
  }));
  private readonly lastHeatmap = signal<HeatmapResponse | null>(null);

  protected readonly heatmapAuthRequired = computed(() => {
    const err = this.heatmap.error();
    return err instanceof HttpErrorResponse && err.status === 401;
  });

  /** null = no heatmap data yet (the map falls back to visit counts). */
  protected readonly busynessByEventId = computed<ReadonlyMap<
    string,
    number
  > | null>(() => {
    const data = this.lastHeatmap();
    if (!data) return null;
    return new Map(data.points.map((p) => [p.event_id, p.intensity]));
  });

  /** Heatmap points, narrowed to the events that pass the active filters. */
  protected readonly heatPoints = computed(() => {
    const data = this.lastHeatmap();
    if (!data) return null;
    if (!this.hasActiveFilters()) return data.points;
    const allowed = new Set(this.events().map((e) => e.id));
    return data.points.filter((p) => allowed.has(p.event_id));
  });

  protected readonly events = computed(() =>
    this.feed.hasValue() ? this.feed.value().items : []
  );

  protected readonly categoryForm: CategoryForm = (() => {
    const selected = new Set(this.filterSvc.filters().categories);
    const controls = {} as Record<CategoryName, FormControl<boolean>>;
    for (const c of categoriesList) {
      controls[c] = new FormControl(selected.has(c), { nonNullable: true });
    }
    return new FormGroup(controls);
  })();

  protected readonly mappedEvents = computed(() =>
    toMappedEvents(this.events())
  );

  protected readonly visibleEvents = computed<MappedEvent[]>(() => {
    const bounds = this.viewBounds();
    const events = this.mappedEvents();
    if (!bounds) return events;
    return events.filter(({ lat, lng }) => bounds.contains([lat, lng]));
  });

  constructor() {
    this.categoryForm.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      const raw = this.categoryForm.getRawValue();
      const categories = categoriesList.filter((c) => raw[c]);
      this.filterSvc.patch({ categories });
    });

    effect(() => {
      const selected = new Set(this.filterSvc.filters().categories);
      const value = {} as Record<CategoryName, boolean>;
      for (const c of categoriesList) value[c] = selected.has(c);
      this.categoryForm.setValue(value, { emitEvent: false });
    });

    effect(() => {
      if (this.heatmap.hasValue()) this.lastHeatmap.set(this.heatmap.value());
    });

    effect(() => {
      const selectedId = this.selectedEventId();
      if (selectedId) this.scrollSelectedCardIntoView(selectedId);
    });
  }

  protected focusEvent(item: MappedEvent): void {
    this.selectedEventId.set(item.event.id);
    this.eventMap()?.focusEvent(item.event.id);
  }

  private scrollSelectedCardIntoView(eventId: string): void {
    const listEl = this.sidebarList()?.nativeElement;
    if (!listEl) return;

    listEl
      .querySelector<HTMLElement>(`[data-event-id="${CSS.escape(eventId)}"]`)
      ?.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
  }
}
