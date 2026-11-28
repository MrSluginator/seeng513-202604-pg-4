import {
  afterNextRender,
  ApplicationRef,
  Component,
  ComponentRef,
  createComponent,
  DestroyRef,
  effect,
  ElementRef,
  EnvironmentInjector,
  inject,
  input,
  model,
  output,
  signal,
  TemplateRef,
  untracked,
  viewChild,
} from '@angular/core';
import * as L from 'leaflet';
import { HeatLayer, HeatLatLng } from 'leaflet.heat';
import pinIcon from '../../../assets/icons/pin.svg';
import type { Event } from '../../../models/event.schema';
import { EventPopup } from '../event-popup/event-popup';
import { ActivatedRoute } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { HeatPoint } from '../../../models/heatmap.schema';

export const DEFAULT_CENTER: L.LatLngTuple = [51.0447, -114.0719];
const DEFAULT_ZOOM = 12;

const PIN_ICON_SIZE: L.PointTuple = [28, 28];
const SELECTED_PIN_ICON_SIZE: L.PointTuple = [36, 36];

const createPinIcon = (selected: boolean): L.DivIcon => {
  const [width, height] = selected ? SELECTED_PIN_ICON_SIZE : PIN_ICON_SIZE;
  return L.divIcon({
    className: selected ? 'event-pin-marker selected' : 'event-pin-marker',
    html: pinIcon,
    iconSize: [width, height],
    iconAnchor: [width / 2, height],
    popupAnchor: [0, -height],
  });
};

const DEFAULT_MARKER_ICON = createPinIcon(false);
const SELECTED_MARKER_ICON = createPinIcon(true);

export interface MappedEvent {
  event: Event;
  lat: number;
  lng: number;
}

export interface PopupContext {
  $implicit: Event;
  event: Event;
}

/** Keeps only events that have coordinates. */
export const toMappedEvents = (events: Event[]): MappedEvent[] =>
  events.flatMap((event) => {
    const lat = event.location?.latitude;
    const lng = event.location?.longitude;
    if (lat == null || lng == null) return [];
    return [{ event, lat, lng }];
  });

@Component({
  selector: 'f-event-map',
  templateUrl: './event-map.html',
  styleUrl: './event-map.css',
})
export class EventMap {
  private readonly appRef = inject(ApplicationRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly environmentInjector = inject(EnvironmentInjector);
  private readonly route = inject(ActivatedRoute);

  /** Events to plot. Ones without coordinates are ignored. */
  readonly events = input<Event[]>([]);
  /** Two-way bindable: set it from outside to select a pin, or react to pin clicks. */
  readonly selectedEventId = model<string | null>(null);
  readonly showHeat = input(true);
  readonly center = input<L.LatLngTuple>(DEFAULT_CENTER);
  readonly zoom = input(DEFAULT_ZOOM);
  readonly showPopup = input(true);
  /** Pan to + open the popup when the selection is changed from outside. */
  readonly focusOnSelect = input(true);
  readonly popupTemplate = input<TemplateRef<PopupContext> | null>(null);
  readonly heatPoints = input<HeatPoint[] | null>(null);
  /** event id -> intensity. null means no heatmap data. */
  readonly busyness = input<ReadonlyMap<string, number> | null>(null);
  readonly busynessTime = input<string | null>(null);

  readonly boundsChange = output<L.LatLngBounds>();

  private readonly mapContainer =
    viewChild.required<ElementRef<HTMLDivElement>>('mapContainer');

  private map?: L.Map;
  private heatLayer?: HeatLayer & L.Layer;
  private markersLayer?: L.LayerGroup;
  private readonly markersById = new Map<string, L.Marker>();
  private readonly activePopups = new Map<
    string,
    { destroy: () => void; ref?: ComponentRef<EventPopup> }
  >();
  private lastFocusedId: string | null = null;

  private readonly mapReady = signal(false);

  private readonly eventParam = toSignal(
    this.route.queryParamMap.pipe(map((p) => p.get('event')))
  );

  constructor() {
    afterNextRender(() => this.initMap());

    effect(() => {
      const id = this.eventParam();
      if (id) this.selectedEventId.set(id);
    });

    // Heat layer: only redraws the heat, never touches markers/popups.
    effect(() => {
      if (!this.mapReady()) return;
      const events = toMappedEvents(this.events());
      const show = this.showHeat();
      const points = this.heatPoints();
      untracked(() => this.syncHeatLayer(events, show, points));
    });

    // Markers: rebuilt only when events/popup config change.
    effect(() => {
      if (!this.mapReady()) return;
      const events = toMappedEvents(this.events());
      this.showPopup();
      this.popupTemplate();
      untracked(() => this.syncMarkersLayer(events));
    });

    // Rebuild heat + markers when the data changes.
    effect(() => {
      if (!this.mapReady()) return;
      const events = toMappedEvents(this.events());
      const showHeat = this.showHeat();
      const points = this.heatPoints();
      this.showPopup();
      this.popupTemplate();
      untracked(() => {
        this.syncHeatLayer(events, showHeat, points);
        this.syncMarkersLayer(events);
      });
    });

    // Push busyness into any popup that's currently open.
    effect(() => {
      this.busyness();
      this.busynessTime();
      untracked(() => this.syncActivePopupBusyness());
    });

    // Highlight / focus the selected pin. Reads events() so it re-runs after
    // markers are rebuilt (e.g. events that arrive after the selection is set).
    effect(() => {
      if (!this.mapReady()) return;
      const selectedId = this.selectedEventId();
      const focus = this.focusOnSelect();
      this.events();
      this.showPopup();
      this.popupTemplate();
      untracked(() => {
        this.updateMarkerHighlight(selectedId);
        if (!selectedId) {
          this.lastFocusedId = null;
          return;
        }
        if (focus && selectedId !== this.lastFocusedId) {
          this.focusEvent(selectedId);
        }
      });
    });
  }

  /** For parents that need the current center (e.g. "near map center" filters). */
  getCenter(): L.LatLng | undefined {
    return this.map?.getCenter();
  }

  focusEvent(id: string): void {
    const marker = this.markersById.get(id);
    if (!this.map || !marker) return;
    this.lastFocusedId = id;
    marker.openPopup();
    this.map.panTo(marker.getLatLng(), { animate: true });
  }

  private initMap(): void {
    const container = this.mapContainer().nativeElement;

    const leafletMap = L.map(container, {
      center: this.center(),
      zoom: this.zoom(),
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(leafletMap);

    this.heatLayer = new HeatLayer([], {
      radius: 35,
      blur: 22,
      max: 1.0,
      maxZoom: 1,
      minOpacity: 0.05,
      gradient: {
        0.2: '#fded24',
        0.5: '#f8903b',
        0.75: '#e7483a',
        1.0: '#a52114',
      },
    }) as unknown as HeatLayer & L.Layer;
    this.heatLayer.addTo(leafletMap);

    this.markersLayer = L.layerGroup().addTo(leafletMap);
    this.map = leafletMap;

    const updateBounds = () => this.boundsChange.emit(leafletMap.getBounds());
    leafletMap.on('moveend zoomend resize', updateBounds);
    updateBounds();

    const resizeObserver = new ResizeObserver(() => {
      leafletMap.invalidateSize({ pan: false });
    });
    resizeObserver.observe(container);

    this.mapReady.set(true);

    this.destroyRef.onDestroy(() => {
      resizeObserver.disconnect();
      this.destroyActivePopups();
      leafletMap.off('moveend zoomend resize', updateBounds);
      leafletMap.remove();
      this.map = undefined;
      this.heatLayer = undefined;
      this.markersLayer = undefined;
      this.markersById.clear();
    });
  }

  private syncHeatLayer(
    events: MappedEvent[],
    show: boolean,
    heatPoints: HeatPoint[] | null
  ): void {
    console.log('heat', {
      show,
      heatPoints: heatPoints?.length,
      events: events.length,
    });
    console.log(heatPoints);
    if (!this.heatLayer) return;
    if (!show) {
      this.heatLayer.setLatLngs([]);
      return;
    }

    if (heatPoints) {
      this.heatLayer.setLatLngs(
        heatPoints.map((p): HeatLatLng => [
          p.latitude,
          p.longitude,
          p.intensity,
        ])
      );
      return;
    }

    // Fallback: no heatmap data yet, use visit counts.
    const maxVisits = Math.max(
      1,
      ...events.map(({ event }) => event.visits_count)
    );
    this.heatLayer.setLatLngs(
      events.map(({ event, lat, lng }): HeatLatLng => [
        lat,
        lng,
        Math.max(0.3, event.visits_count / maxVisits),
      ])
    );
  }

  private syncMarkersLayer(events: MappedEvent[]): void {
    if (!this.markersLayer) return;

    this.destroyActivePopups();
    this.markersLayer.clearLayers();
    this.markersById.clear();

    for (const { event, lat, lng } of events) {
      const marker = L.marker([lat, lng], { icon: DEFAULT_MARKER_ICON });

      if (this.showPopup()) {
        marker.bindPopup(() => this.createPopupContent(event, marker));
      }
      marker.on('click', () => {
        // Selection came from the map itself, so don't pan.
        this.lastFocusedId = event.id;
        this.selectedEventId.set(event.id);
      });
      marker.addTo(this.markersLayer);
      this.markersById.set(event.id, marker);
    }
  }

  private updateMarkerHighlight(selectedId: string | null): void {
    for (const [id, marker] of this.markersById) {
      if (id === selectedId) {
        marker.setIcon(SELECTED_MARKER_ICON);
        marker.setZIndexOffset(1000);
      } else {
        marker.setIcon(DEFAULT_MARKER_ICON);
        marker.setZIndexOffset(0);
      }
    }
  }

  private createPopupContent(event: Event, marker: L.Marker): HTMLElement {
    const template = this.popupTemplate();
    let element: HTMLElement;
    const entry: { destroy: () => void; ref?: ComponentRef<EventPopup> } = {
      destroy: () => {
        /* */
      },
    };

    if (template) {
      const viewRef = template.createEmbeddedView({ $implicit: event, event });
      this.appRef.attachView(viewRef);
      viewRef.detectChanges();
      element = document.createElement('div');
      element.append(...viewRef.rootNodes);
      entry.destroy = () => {
        this.appRef.detachView(viewRef);
        viewRef.destroy();
      };
    } else {
      const ref = createComponent(EventPopup, {
        environmentInjector: this.environmentInjector,
      });
      ref.setInput('event', event);
      this.applyPopupBusyness(event.id, ref);
      this.appRef.attachView(ref.hostView);
      ref.changeDetectorRef.detectChanges();
      element = ref.location.nativeElement as HTMLElement;
      entry.ref = ref;
      entry.destroy = () => {
        this.appRef.detachView(ref.hostView);
        ref.destroy();
      };
    }

    this.activePopups.set(event.id, entry);

    const cleanup = () => {
      marker.off('popupclose', cleanup);
      marker.off('remove', cleanup);
      if (this.activePopups.get(event.id) !== entry) return;
      this.activePopups.delete(event.id);
      entry.destroy();
    };
    marker.on('popupclose', cleanup);
    marker.on('remove', cleanup);

    return element;
  }

  private applyPopupBusyness(
    eventId: string,
    ref: ComponentRef<EventPopup>
  ): void {
    const busyness = this.busyness();
    if (!busyness) {
      ref.setInput('busyness', null);
      ref.setInput('busynessTime', null);
      return;
    }
    ref.setInput('busyness', busyness.get(eventId) ?? 0);
    ref.setInput('busynessTime', this.busynessTime());
  }

  private syncActivePopupBusyness(): void {
    for (const [eventId, { ref }] of this.activePopups) {
      if (!ref) continue; // custom templates handle their own data
      this.applyPopupBusyness(eventId, ref);
      ref.changeDetectorRef.detectChanges();
    }
  }

  private destroyActivePopups(): void {
    for (const { destroy } of this.activePopups.values()) destroy();
    this.activePopups.clear();
  }
}
