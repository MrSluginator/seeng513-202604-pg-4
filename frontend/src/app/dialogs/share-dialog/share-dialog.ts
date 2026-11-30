import {
  Component,
  ElementRef,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { environment } from '../../../environments/environment';
import { Event } from '../../../models/event.schema';
import { Button } from '../../atoms/button/button';

@Component({
  imports: [Button],
  selector: 'f-share-dialog',
  styleUrl: './share-dialog.css',
  templateUrl: './share-dialog.html',
})
export class ShareDialog {
  readonly event = input.required<Event>();

  private readonly dialog =
    viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly copied = signal(false);

  async copy() {
    const link = `${environment.websiteUrl}/event/${this.event().id}`;

    try {
      await navigator.clipboard.writeText(link);
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    } catch (error) {
      console.error('Failed to copy to clipboard', error);
    }
  }

  open(): void {
    this.dialog().nativeElement.showModal();
  }

  protected cancel(): void {
    this.dialog().nativeElement.close();
  }

  protected onBackdropClick(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) this.cancel();
  }
}
