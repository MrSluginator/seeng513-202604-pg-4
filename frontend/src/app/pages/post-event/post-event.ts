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
import { RangeFilter } from '../../molecules/range-filter/range-filter';
import { AllCategories } from '../../molecules/category/all-categories';
import { TextInput } from '../../atoms/text-input/text-input';
import { EventCard } from '../../components/event-card/event-card';
import { Tag } from '../../../models/tag.schema';
import { Button } from '../../atoms/button/button';
import { EventDetail, EventForm } from '../../../models/event.schema';
import {
  categoriesList,
  CategoryName,
} from '../../molecules/category/categories';
import { range2Price, range2Time } from '../../../utils/format';
import { Widget } from '../../atoms/widget/widget';
import { Icon } from '../../atoms/icon/icon';
import { TextField } from '../../atoms/text-field/text-field';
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
    RangeFilter,
    AllCategories,
    TextInput,
    TextField,
    EventCard,
    Button,
    Widget,
    Icon,
    SearchResultTemplate,
  ],
  selector: 'f-post-event',
  styleUrl: './post-event.css',
  templateUrl: './post-event.html',
})
export class PostEvent {
  private readonly injector = inject(Injector);
  private readonly eventApi = inject(EventService);

  /** Source of truth. The form reads and writes this signal. */
  protected readonly model = signal<EventForm>({
      title: '',
      summary: '',
      description: '',
      time: {
        start_time: new Date(),
        end_time: new Date(),
      },
      price: {
        price_min: 0,
        price_max: 20,
        currency: 'CAD',
      },
      location: {
        name: '',
        longitude: 0,
        latitude: 0,
      },

      tags: [],
      photos: [],
  });

  readonly form = form(this.model, (path) => {
    validateStandardSchema(path, EventForm);
  });

  readonly previewOpen = signal(false); // mobile "Preview post" toggle
  private readonly submitAttempted = signal(false);

  readonly images = computed(() => this.model().images);
  readonly selectedTags = computed(() => this.model().tags);
  readonly suggestedTags = computed(() => {
    const cats = this.model().categories;
    const cat = categoriesList.find((c) => cats[c]);
    return cat ? SUGGESTED_TAGS[cat] : [];
  });

  readonly preview = computed<EventDetail>(() => {
    const v = this.model();
    return {
      id: '',
      title: v.title || 'Event Title',
      summary: v.summary || 'Event summary line here',
      time: v.time,
      price: v.price ? range2Price(v.price) : {},
      location: v.location
        ? { longitude: 0, latitude: 0, name: v.location }
        : null,
      visits_count: 0,
      review_count: 0,
      rating: 0,
      photos: v.images.map((img, i) => ({
        id: img.id,
        url: img.url,
        is_cover: img.is_cover,
        display_order: i,
      })),
      tags: v.tags,

      creator_id: '',
      description: v.description || 'Event description line here',
      crowd_by_hour: [],
      shares_count: 0,
      created_at: new Date(),
      updated_at: new Date(),
    } as EventDetail;
  });

  /** Show an error once the field was touched/edited (or after a failed submit). */
  showError<T>(field: FieldTree<T>): boolean {
    const s = field();
    return s.invalid() && (s.touched() || s.dirty() || this.submitAttempted());
  }

  // ---- images ----
  onFiles(files: FileList | null) {
    if (!files?.length) return;
    const added = Array.from(files)
      .filter((f) => f.type.startsWith('image/'))
      .map((file) => ({
        id: crypto.randomUUID(),
        file,
        url: URL.createObjectURL(file),
        is_cover: false,
      }));
    const images = [...this.form.images().value(), ...added];
    if (images.length && !images.some((img) => img.is_cover)) {
      images[0].is_cover = true;
    }
    this.form.images().value.set(images);
    this.form.images().markAsDirty();
  }

  removeImage(img: UploadedImage) {
    URL.revokeObjectURL(img.url);
    const images = this.form
      .images()
      .value()
      .filter((i) => i.id !== img.id);
    if (img.is_cover && images.length) {
      images[0].is_cover = true;
    }
    this.form.images().value.set(images);
    this.form.images().markAsDirty();
  }

  setCover(img: UploadedImage) {
    const images = this.form
      .images()
      .value()
      .map((i) => ({ ...i, is_cover: i.id === img.id }));
    this.form.images().value.set(images);
  }

  toggleTag(t: Tag) {
    const cur = this.form.tags().value();
    this.setTags(
      cur.some((x) => x.slug === t.slug)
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
    return (
      response
        .filter((tag) => scoreTagRelevance(tag, query) > 0)
        // best match first (the old code sorted ascending)
        .sort(
          (a, b) => scoreTagRelevance(b, query) - scoreTagRelevance(a, query)
        )
        .map((tag) => ({ label: tag.name, value: tag }))
    );
  };

  create() {
    submit(this.form, async () => {
      const event = this.model();
      await this.eventApi.createEvent(event);
    });
    if (this.form().invalid()) {
      this.submitAttempted.set(true);
      // wait for the template to render the error state before scrolling
      afterNextRender(
        () =>
          document
            .querySelector<HTMLElement>('[data-invalid="true"]')
            ?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
        { injector: this.injector }
      );
      return;
    }
    const { images, ...rest } = this.model();
    const body = new FormData();
    images.forEach((i) => body.append('images', i.file));
    body.append(
      'event',
      JSON.stringify({ ...rest, tags: rest.tags.map((t) => t.slug) })
    );
    // this.events.create(body).subscribe(...)
    console.log('submit', rest);
    this.eventApi.createEvent(body);
  }
}
