import { HttpClient, httpResource } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import {
  EventDetail,
  EventList,
  Event,
  EventCreate,
  EventUpdate,
} from '../../models/event.schema';
import { HeatmapQuery, HeatmapResponse } from '../../models/heatmap.schema';
import { isUUID } from '../../utils/validation';
import { environment } from '../../environments/environment';
import { EventQuery, FilterProps } from '../../models/filters.schema';
import { firstValueFrom } from 'rxjs';
import { z } from 'zod';
import { Tag } from '../../models/tag.schema';
import { SparkVote } from '../../models/sparks.schema';
import { toHttpParams } from '../../utils/format';

@Service()
export class EventService {
  private readonly http = inject(HttpClient);
  private base = `${environment.apiBaseUrl}/events`;
  private heatmapBase = `${environment.apiBaseUrl}/heatmap`;

  getEvent(id: () => string) {
    return httpResource(
      () => (isUUID(id()) ? `${this.base}/${id()}` : undefined),
      { parse: Event.parse }
    );
  }

  deleteEvent(eventId: string) {
    return this.http.delete(`${this.base}/${eventId}`);
  }

  createEvent(event: EventCreate) {
    return this.http.post(this.base, event);
  }

  updateEvent(eventId: string, event: EventUpdate) {
    return isUUID(eventId)
      ? this.http.patch(`${this.base}/eventId`, event)
      : null;
  }

  getEventDetails(id: () => string | null) {
    return httpResource(
      () => (isUUID(id()) ? `${this.base}/${id()}` : undefined),
      { parse: EventDetail.parse }
    );
  }

  getRandomEvent() {
    return firstValueFrom(this.http.get(`${this.base}/random`)).then((res) =>
      Event.parse(res)
    );
  }

  listEvents(filters: () => FilterProps) {
    return httpResource(
      () => ({
        url: this.base,
        params: toHttpParams(EventQuery.parse(filters())),
      }),
      {
        parse: EventList.parse,
        defaultValue: { total: 0, items: [] },
      }
    );
  }

  fetchEvents(filters: FilterProps, limit = 20, offset = 0) {
    return firstValueFrom(
      this.http.get(this.base, {
        params: {
          ...toHttpParams(EventQuery.parse(filters)),
          limit,
          offset,
        },
      })
    ).then((res) => EventList.parse(res));
  }

  getFeatured(limit = 10) {
    return httpResource(
      () => ({
        url: this.base,
        params: {
          sort: 'visits_count',
          order: 'desc',
          limit,
        },
      }),
      {
        parse: EventList.parse,
        defaultValue: { total: 0, items: [] },
      }
    );
  }

  listTags() {
    return httpResource(() => `${this.base}/tags`, {
      parse: z.array(Tag).parse,
    });
  }

  fetchTags() {
    return firstValueFrom(this.http.get(`${this.base}/tags`)).then((res) =>
      z.array(Tag).parse(res)
    );
  }

  getHeatmap(query: () => HeatmapQuery) {
    return httpResource(
      () => {
        const params = toHttpParams(query());
        return {
          url: this.heatmapBase,
          params,
        };
      },
      {
        parse: HeatmapResponse.parse,
      }
    );
  }

  sparkEvent(eventId: string, spark: SparkVote) {
    return this.http.post(`${this.base}/${eventId}/spark`, spark);
  }
}
