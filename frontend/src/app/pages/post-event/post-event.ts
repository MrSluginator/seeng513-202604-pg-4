import {
  afterNextRender,
  Component,
  computed,
  inject,
  Injector,
  signal,
} from '@angular/core';
import {
  FieldTree,
  form,
  FormField,
  submit,
  validateStandardSchema,
} from '@angular/forms/signals';
import { Divider } from '../../atoms/divider/divider';
import {
  SearchBar,
  SearchFn,
  SearchResultTemplate,
} from '../../molecules/search-bar/search-bar';
import { AllCategories } from '../../molecules/category/all-categories';
import { TextInput } from '../../atoms/text-input/text-input';
import { EventCard } from '../../components/event-card/event-card';
import { Tag } from '../../../models/tag.schema';
import { Button } from '../../atoms/button/button';
import {
  EventCreate,
  EventDetail,
  EventForm,
} from '../../../models/event.schema';
import {
  categoriesList,
  CategoryName,
} from '../../molecules/category/categories';
import { Widget } from '../../atoms/widget/widget';
import { Icon } from '../../atoms/icon/icon';
import { TextField } from '../../atoms/text-field/text-field';
// TODO(signal-forms): NEW component, FormValueControl<Date> (code from earlier).
import { DatetimeInput } from '../../molecules/datetime-input/datetime-input';
import { scoreTagRelevance } from '../../../utils/search-score';
import { EventService } from '../../services/event-service';

const SUGGESTED_TAGS: Record<CategoryName, Tag[]> = {
  food: [],
  sights: [],
  events: [],
  activities: [],
  nightlife: [],
  other: [],
};

@Component({
  imports: [
    FormField,
    Divider,
    SearchBar,
    AllCategories,
    TextInput,
    TextField,
    DatetimeInput,
    EventCard,
    Button,
    Widget,
    Icon,
    SearchResultTemplate,
    // RangeFilter removed: time and price no longer use it (see template TODOs)
  ],
  selector: 'f-post-event',
  styleUrl: './post-event.css',
  templateUrl: './post-event.html',
})
export class PostEvent {
  private readonly injector = inject(Injector);
  private readonly eventApi = inject(EventService);

  /**
   * Source of truth. The form reads and writes this signal.
   * TODO(signal-forms): EventForm (the schema) must use plain z.date() for the
   * time fields and PhotoCreate ({ url, is_cover }) for photos, not Photo.
   * Its type must also include recurrence_pattern and recurrence_end_date, or
   * drop those two lines below.
   */
  protected readonly model = signal<EventForm>({
    title: '',
    summary: '',
    description: '',
    time: {
      start_time: new Date(),
      end_time: new Date(Date.now() + 2 * 60 * 60 * 1000), // +2h, not equal to start
      recurrence_pattern: 'none',
      recurrence_end_date: null,
    },
    price: { price_min: 0, price_max: 20, currency: 'CAD' },
    location: { name: '', latitude: 0, longitude: 0 },
    tags: [],
    photos: [],
  });

  /** All validation lives in the zod schema; no per-field rules here. */
  readonly form = form(this.model, (path) => {
    validateStandardSchema(path, EventForm);
  });

  /** Categories only drive tag suggestions, so they're a separate small form. */
  protected readonly categoryModel = signal(
    Object.fromEntries(categoriesList.map((c) => [c, false])) as Record<
      CategoryName,
      boolean
    >
  );
  // TODO(signal-forms): AllCategories needs its [form] input changed to
  // FieldTree<Record<CategoryName, boolean>> (see template).
  protected readonly categoryForm = form(this.categoryModel);

  readonly previewOpen = signal(false); // mobile "Preview post" toggle

  readonly photos = computed(() => this.model().photos);
  readonly selectedTags = computed(() => this.model().tags);
  readonly suggestedTags = computed(() => {
    const cats = this.categoryModel();
    const cat = categoriesList.find((c) => cats[c]);
    return cat ? SUGGESTED_TAGS[cat] : [];
  });

  readonly preview = computed<EventDetail>(() => {
    const v = this.model();
    return {
      id: '',
      title: v.title || 'Event Title',
      summary: v.summary || 'Event summary line here',
      description: v.description || 'Event description line here',
      time: v.time,
      price: v.price,
      location: v.location,
      photos: v.photos.map((p, i) => ({
        id: p.url,
        url: p.url,
        is_cover: p.is_cover,
        display_order: i,
      })),
      tags: v.tags,
      visits_count: 0,
      review_count: 0,
      rating: 0,
      creator_id: '',
      crowd_by_hour: {},
      shares_count: 0,
      created_at: new Date(),
      updated_at: new Date(),
    } as unknown as EventDetail;
  });

  /** Show an error once touched or edited. submit() touches every field. */
  showError<T>(field: FieldTree<T>): boolean {
    const s = field();
    return s.invalid() && (s.touched() || s.dirty());
  }

  /** First error message for a field (the text comes from the zod schema). */
  firstError<T>(field: FieldTree<T>): string | undefined {
    return field().errors()[0]?.message;
  }

  // ---- photos (URLs, not files) ----
  addPhoto(url: string) {
    const clean = url.trim();
    const photos = [...this.form.photos().value()];
    if (!clean || photos.some((p) => p.url === clean)) return;
    photos.push({ url: clean, is_cover: photos.length === 0 });
    this.setPhotos(photos);
  }

  removePhoto(url: string) {
    const photos = this.form
      .photos()
      .value()
      .filter((p) => p.url !== url);
    if (photos.length && !photos.some((p) => p.is_cover)) {
      photos[0] = { ...photos[0], is_cover: true };
    }
    this.setPhotos(photos);
  }

  setCover(url: string) {
    this.setPhotos(
      this.form
        .photos()
        .value()
        .map((p) => ({ ...p, is_cover: p.url === url }))
    );
  }

  private setPhotos(photos: EventForm['photos']) {
    const f = this.form.photos();
    f.value.set(photos);
    f.markAsDirty();
    f.markAsTouched();
  }

  // ---- tags ----
  isSelected(t: Tag): boolean {
    return this.selectedTags().some((x) => x.slug === t.slug);
  }

  toggleTag(t: Tag) {
    const cur = this.form.tags().value();
    this.setTags(
      this.isSelected(t)
        ? cur.filter((x) => x.slug !== t.slug)
        : [...cur, t]
    );
  }

  removeTag(t: Tag) {
    this.setTags(
      this.form
        .tags()
        .value()
        .filter((x) => x.slug !== t.slug)
    );
  }

  private setTags(tags: Tag[]) {
    const f = this.form.tags();
    f.value.set(tags);
    f.markAsDirty();
    f.markAsTouched();
  }

  protected searchTags: SearchFn<Tag> = async (query) => {
    const response = await this.eventApi.fetchTags();
    return response
      .filter((tag) => scoreTagRelevance(tag, query) > 0)
      // best match first (the old code sorted ascending)
      .sort((a, b) => scoreTagRelevance(b, query) - scoreTagRelevance(a, query))
      .map((tag) => ({ label: tag.name, value: tag }));
  };

  // ---- submit ----
  create() {
    // submit() marks every field touched and only runs the callback when valid.
    submit(this.form, async () => {
      // TODO(signal-forms): createEvent must take the flat JSON payload and use
      // http.post(...) with JSON, not FormData. Dates serialize to ISO strings.
      await this.eventApi.createEvent(EventCreate.parse(this.model()));
    });

    if (this.form().invalid()) {
      // wait for the error state to render before scrolling to it
      afterNextRender(
        () =>
          document
            .querySelector<HTMLElement>('[data-invalid="true"]')
            ?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
        { injector: this.injector }
      );
    }
  }
}
