import {
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { Button } from '../../atoms/button/button';
import { UserService } from '../../services/user-service';
import { EventService } from '../../services/event-service';
import { UserMe } from '../../../models/user.schema';
import { DEFAULT_FILTERS, SORT_OPTIONS } from '../../../models/filters.schema';
import { EventGrid } from '../../components/event-grid/event-grid';
import { SavedEventService } from '../../services/saved-event-service';
import { AuthService } from '../../services/auth-service';
import { Icon } from '../../atoms/icon/icon';
import { ProfileService } from '../../services/profile-service';
import { FilterService } from '../../services/filter-service';
import {
  MenuButton,
  MenuOption,
} from '../../molecules/menu-button/menu-button';
import {
  SearchFn,
  SearchResult,
} from '../../molecules/search-bar/search-bar.types';
import { Event } from '../../../models/event.schema';
import { SearchBar } from '../../molecules/search-bar/search-bar';
import { FilterButton } from '../../molecules/filter-button/filter-button';
import { Widget } from '../../atoms/widget/widget';
import { Footer } from '../../components/footer/footer';

@Component({
  selector: 'f-profile',
  imports: [
    Button,
    EventGrid,
    Icon,
    SearchBar,
    FilterButton,
    MenuButton,
    Widget,
    Footer,
  ],
  templateUrl: './profile.html',
  styleUrl: './profile.css',
})
export class Profile {
  private userApi = inject(UserService);
  private eventApi = inject(EventService);
  private savedEventApi = inject(SavedEventService);
  private profileApi = inject(ProfileService);
  private filterSvc = inject(FilterService);
  private auth = inject(AuthService);
  private router = inject(Router);

  readonly id = input<string>('');
  readonly userId = computed(() => this.id() ?? this.auth.user()?.id);
  readonly sparks = this.userApi.getUserSparks(this.userId);
  protected sparked = signal(false);
  protected pending = signal(false);

  protected user = this.profileApi.getProfile(this.userId);
  protected isMe = computed<boolean>(
    () => this.user.hasValue() && this.user.value().id === this.auth.user()?.id
  );

  protected socials = computed(() => {
    if (!this.user.hasValue()) return;
    const u = this.user.value();
    if (!u) return [];
    // TODO: replace with the real fields on UserMe
    return [
      { label: 'Instagram', url: '' },
      { label: 'TikTok', url: '' },
      { label: 'Facebook', url: '' },
    ].filter((s) => !!s.url);
  });

  private readonly _events = this.profileApi.getUserEvents(
    this.userId,
    this.filterSvc.filters
  );
  protected readonly events = computed(
    () =>
      this._events.value().items.map((event) => ({
        ...event,
        is_saved: this.savedEventApi.isSaved(event.id),
      })) || []
  );

  protected readonly sortOptions: MenuOption[] = SORT_OPTIONS;

  protected readonly search: SearchFn<Event> = async (query) => {
    const res = await this.savedEventApi.fetchSavedEvents({
      ...this.filterSvc.filters(),
      query: query,
    });
    return res.items.map((info) => ({
      label: info.event.title,
      value: info.event,
    }));
  };

  constructor() {
    effect(() => {
      this.userId();
      this.sparked.set(false);
    });
  }

  protected onSpark(): void {
    const prev = this.sparked();
    this.sparked.set(!prev);
    this.pending.set(true);

    // const req$ = this.eventApi.sparkEvent(this.event().id, {
    //   amount: prev ? -1 : 1,
    // });
    // req$.pipe(finalize(() => this.pending.set(false))).subscribe({
    //   error: () => this.sparked.set(prev),
    // });
    this.pending.set(false);
  }

  protected selectEvent(result: SearchResult<Event>): void {
    this.router.navigate(['/event', result.value.id]);
  }

  protected onSettings() {
    this.router.navigate(['/settings']);
  }

  protected onLogout() {
    this.auth.logout();
    this.router.navigate(['/']);
  }
}
