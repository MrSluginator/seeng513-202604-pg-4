import {
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Button } from '../../atoms/button/button';
import { UserService } from '../../services/user-service';
import { EventService } from '../../services/event-service';
import { UserMe } from '../../../models/user.schema';
import { DEFAULT_FILTERS, FilterProps } from '../../../models/filters';
import { EventGrid } from '../../components/event-grid/event-grid';
import { SavedEventService } from '../../services/saved-event-service';
import { AuthService } from '../../services/auth-service';
import { finalize } from 'zod/v4/core';
import { Icon } from '../../atoms/icon/icon';

@Component({
  selector: 'f-profile',
  imports: [Button, EventGrid, Icon],
  templateUrl: './profile.html',
  styleUrl: './profile.css',
})
export class Profile {
  private userApi = inject(UserService);
  private eventApi = inject(EventService);
  private savedEventApi = inject(SavedEventService);
  private auth = inject(AuthService);
  private router = inject(Router);

  readonly userId = input<string>('');
  readonly sparks = this.userApi.getUserSparks(this.userId);
  protected sparked = signal(false);
  protected pending = signal(false);

  protected user = signal<UserMe | null>(null);
  protected isMe = computed<boolean>(
    () => !this.userId() || this.userId() === this.auth.user()?.id
  );

  protected socials = computed(() => {
    const u = this.user();
    if (!u) return [];
    // TODO: replace with the real fields on UserMe
    return [
      { label: 'Instagram', url: '' },
      { label: 'TikTok', url: '' },
      { label: 'Facebook', url: '' },
    ].filter((s) => !!s.url);
  });

  private readonly _events = this.eventApi.listEvents(() => ({
    ...DEFAULT_FILTERS,
    sort: 'date',
    sortDirection: 'desc',
  }));
  protected readonly events = computed(
    () =>
      this._events.value().items.map((event) => ({
        ...event,
        is_saved: this.savedEventApi.isSaved(event.id),
      })) || []
  );

  constructor() {
    effect(() => {
      if (this.userId()) {
        this.userApi.getMe().subscribe((me) => this.user.set(me));
        this.sparked.set(false);
      }
    });
  }

  protected createEvent(): void {
    this.router.navigate(['/post']);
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
}
