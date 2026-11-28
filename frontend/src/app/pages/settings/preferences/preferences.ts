import { finalize } from 'rxjs';
import { Component, computed, inject, signal } from '@angular/core';
import { ToggleButton } from '../../../atoms/toggle-button/toggle-button';
import { Button } from '../../../atoms/button/button';
import { FormsModule } from '@angular/forms';
import { Divider } from '../../../atoms/divider/divider';
import {
  MenuButton,
  MenuOption,
} from '../../../molecules/menu-button/menu-button';
import { Widget } from '../../../atoms/widget/widget';
import { EventService } from '../../../services/event-service';
import { Tag } from '../../../../models/tag.schema';
import { UserService } from '../../../services/user-service';
import { submit } from '@angular/forms/signals';
import { SearchFn } from '../../../molecules/search-bar/search-bar.types';
import {
  SearchBar,
  SearchResultTemplate,
} from '../../../molecules/search-bar/search-bar';

function scoreTagRelevance(tag: Tag, rawQuery: string): number {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return 0;

  const name = tag.name.toLowerCase();
  const slug = (tag.slug ?? '').toLowerCase();

  let score = 0;

  if (name === query) {
    score += 100;
  } else if (name.startsWith(query)) {
    score += 70;
  } else if (name.includes(query)) {
    score += 50;
  }

  if (slug.includes(query)) score += 25;

  const terms = query.split(/\s+/).filter(Boolean);
  if (terms.length > 1) {
    for (const term of terms) {
      if (name.includes(term)) score += 15;
      if (slug.includes(term)) score += 6;
    }
  }

  return score;
}

@Component({
  selector: 'f-preferences',
  imports: [
    ToggleButton,
    Button,
    FormsModule,
    Divider,
    MenuButton,
    Widget,
    SearchBar,
    SearchResultTemplate,
  ],
  templateUrl: './preferences.html',
  styleUrl: './preferences.css',
})
export class Preferences {
  private eventApi = inject(EventService);
  private userApi = inject(UserService);

  private preferredTags = signal<Tag[]>([]);
  private _tags = this.eventApi.listTags();
  protected tags = computed<Tag[]>(() =>
    this._tags.hasValue() ? this._tags.value() : []
  );

  protected invertSelection = signal(false);
  protected trackHistory = signal(true);
  protected adultContent = signal(false);
  protected shareActivity = signal(true);

  protected feedMode = signal('preferred');
  protected feedOptions: MenuOption[] = [
    { value: 'preferred', label: 'Preferred Tags Only' },
    { value: 'all', label: 'All Events' },
  ];

  protected loading = signal(true);

  constructor() {
    this.userApi
      .getPreferredTags()
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (tags) => {
          this.preferredTags.set(tags);
        },
      });
  }

  addTag(t: Tag) {
    const cur = this.preferredTags();
    if (!cur.find((tag) => tag.slug === t.slug)) {
      this.preferredTags.set(cur.concat([t]));
    }
  }

  removeTag(t: Tag) {
    const cur = this.preferredTags();
    this.preferredTags.set(cur.filter((x) => x.slug !== t.slug));
  }

  protected searchTags: SearchFn<Tag> = async (query) => {
    const tags = (await this.eventApi.fetchTags())
      .filter((tag) => scoreTagRelevance(tag, query) > 0)
      .sort(
        (a, b) => scoreTagRelevance(a, query) - scoreTagRelevance(b, query)
      );
    return tags.map((tag) => ({ label: tag.name, value: tag }));
  };

  protected invite() {
    /* */
  }
  protected createGroup() {
    /* */
  }

  protected save() {
    console.log('save');
    this.loading.set(true);
    this.userApi
      .replacePreferredTags(this.preferredTags().map((tag) => tag.id))
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (tags) => {
          this.preferredTags.set(tags);
        },
      });
  }
}
