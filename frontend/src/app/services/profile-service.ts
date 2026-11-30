import { HttpClient, httpResource } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '../../environments/environment';
import { isUUID } from '../../utils/validation';
import { Profile } from '../../models/user.schema';
import { EventQuery, FilterProps } from '../../models/filters.schema';
import { toHttpParams } from '../../utils/format';
import { EventList } from '../../models/event.schema';

@Service()
export class ProfileService {
  private readonly http = inject(HttpClient);
  private base = `${environment.apiBaseUrl}/users`;

  getProfile(userId: () => string) {
    return httpResource(
      () => (isUUID(userId()) ? `${this.base}/${userId()}` : undefined),
      { parse: Profile.parse }
    );
  }

  getUserEvents(userId: () => string, filters: () => FilterProps) {
    return httpResource(
      () => ({
        url: `${this.base}/${userId()}/events`,
        params: toHttpParams(EventQuery.parse(filters())),
      }),
      {
        parse: EventList.parse,
        defaultValue: { total: 0, items: [] },
      }
    );
  }
}
